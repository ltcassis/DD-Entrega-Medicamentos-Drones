
const express = require('express');
const pool = require('../db');

const router = express.Router();

const VELOCIDADE_KMH = 30;

// Cache local para evitar repetir consultas durante a execução.
const cache = new Map();
let proximaConsulta = Promise.resolve();

function erroHttp(status, mensagem) {
  return Object.assign(new Error(mensagem), { status });
}

function normalizarCep(cep) {
  return String(cep || '').replace(/\D/g, '');
}

function aguardar(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Consultas sequenciais com intervalo mínimo de 1,1 segundo.
function reservarConsulta() {
  const anterior = proximaConsulta;
  let liberar;
  proximaConsulta = new Promise(resolve => {
    liberar = resolve;
  });

  return (async () => {
    await anterior;
    await aguardar(1100);
    return liberar;
  })();
}

async function geocodificar(endereco, numeroEsperado) {
  const chave = JSON.stringify(endereco);

  if (cache.has(chave)) {
    return cache.get(chave);
  }

  const liberar = await reservarConsulta();

  try {
    if (cache.has(chave)) {
      return cache.get(chave);
    }

    const url = new URL(
      'https://nominatim.openstreetmap.org/search'
    );

    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('limit', '5');
    url.searchParams.set('countrycodes', 'br');

    url.searchParams.set('street', endereco.rua);
    url.searchParams.set('city', endereco.cidade);
    url.searchParams.set('state', endereco.estado);
    url.searchParams.set('country', 'Brasil');

    if (endereco.cep) {
      url.searchParams.set('postalcode', endereco.cep);
    }

    let resposta;

    try {
      resposta = await fetch(url, {
        headers: {
          'User-Agent': 'DD-TCC-Jacarei/1.0 (prototipo academico)',
          'Accept-Language': 'pt-BR'
        },
        signal: AbortSignal.timeout(12000)
      });
    } catch {
      throw erroHttp(
        502,
        'Não foi possível acessar o serviço de geocodificação'
      );
    }

    if (!resposta.ok) {
      throw erroHttp(
        502,
        `Serviço de geocodificação indisponível (${resposta.status})`
      );
    }

    const resultados = await resposta.json();

    const encontrado = resultados.find(item => {
      const numero = String(
        item.address?.house_number || ''
      ).trim();

      return numero === String(numeroEsperado).trim();
    });

    if (!encontrado) {
        throw erroHttp(
            422,
            'Geocodificação sem número confirmado para: ' +
            endereco.cidade + ', CEP ' + endereco.cep +
            '. Verifique o endereço cadastrado.'
        );
    }

    const latitude = Number(encontrado.lat);
    const longitude = Number(encontrado.lon);

    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      throw erroHttp(422, 'Coordenadas geográficas inválidas');
    }

    const coordenadas = { latitude, longitude };

    cache.set(chave, coordenadas);

    return coordenadas;

  } finally {
    liberar();
  }
}

function radianos(graus) {
  return graus * Math.PI / 180;
}

function haversine(origem, destino) {
  const raioTerraKm = 6371;

  const lat1 = radianos(origem.latitude);
  const lat2 = radianos(destino.latitude);
  const diferencaLatitude = lat2 - lat1;
  const diferencaLongitude = radianos(
    destino.longitude - origem.longitude
  );

  const a =
    Math.sin(diferencaLatitude / 2) ** 2 +
    Math.cos(lat1) *
    Math.cos(lat2) *
    Math.sin(diferencaLongitude / 2) ** 2;

  return 2 * raioTerraKm * Math.asin(
    Math.sqrt(Math.min(1, a))
  );
}

// Gera o planejamento de uma entrega já cadastrada.
router.post('/agendamento/:id', async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({
      erro: 'ID do agendamento inválido'
    });
  }

  try {
    if (process.env.GEOCODE_MODO_DEMONSTRACAO !== 'true') {
      throw erroHttp(
        403,
        'Geocodificação de demonstração desativada'
      );
    }

    const consulta = await pool.query(`
      SELECT
        a.id,
        a.status AS agendamento_status,
        e.id AS entrega_id,
        p.logradouro,
        p.numero,
        p.bairro,
        p.cidade,
        p.estado,
        p.cep,
        p.latitude,
        p.longitude,
        p.localizacao_metodo
      FROM agendamentos a
      JOIN pacientes p ON p.id = a.paciente_id
      JOIN entregas e ON e.agendamento_id = a.id
      WHERE a.id = $1
    `, [id]);

    if (!consulta.rowCount) {
      throw erroHttp(
        404,
        'Agendamento ou entrega não encontrado'
      );
    }

    const dados = consulta.rows[0];

    if (
      !['CONFIRMADA', 'EM_PREPARACAO', 'EM_ENTREGA']
        .includes(dados.agendamento_status)
    ) {
      throw erroHttp(
        409,
        'A rota só pode ser planejada após confirmação, ' +
        'antes da conclusão da entrega'
      );
    }

    const existente = await pool.query(`
      SELECT id FROM rotas WHERE entrega_id = $1
    `, [dados.entrega_id]);

    if (existente.rowCount) {
      throw erroHttp(409, 'Esta entrega já possui uma rota');
    }

    const numeroOrigem = '121';

    
    const origem = {
        latitude: Number(process.env.ORIGEM_LATITUDE),
        longitude: Number(process.env.ORIGEM_LONGITUDE)
    };

    if (
        !Number.isFinite(origem.latitude) ||
        !Number.isFinite(origem.longitude) ||
        origem.latitude < -90 ||
        origem.latitude > 90 ||
        origem.longitude < -180 ||
        origem.longitude > 180
    ) {
        throw erroHttp(
        500,
        'Coordenadas da farmácia não configuradas corretamente'
    );
    }



    let destino;
    let fonteDestino = 'GEOCODIFICACAO_NUMERO_CONFIRMADO';

    if (
    dados.latitude !== null &&
    dados.longitude !== null &&
    Number.isFinite(Number(dados.latitude)) &&
    Number.isFinite(Number(dados.longitude)) &&
    Number(dados.latitude) >= -90 &&
    Number(dados.latitude) <= 90 &&
    Number(dados.longitude) >= -180 &&
    Number(dados.longitude) <= 180
    ) {

    destino = {
        latitude: Number(dados.latitude),
        longitude: Number(dados.longitude)
    };
    fonteDestino = dados.localizacao_metodo || 'COORDENADAS_LEGADAS_NAO_VERIFICADAS';
} else {
    
    destino = await geocodificar({
        rua: `${dados.logradouro}, ${dados.numero}`,
        cidade: dados.cidade,
        estado: dados.estado,
        cep: normalizarCep(dados.cep)
    }, dados.numero);
}


    const distancia = haversine(origem, destino);

    const distanciaKm = Number(distancia.toFixed(3));
    const tempoMin = Math.max(
      1,
      Math.ceil(distancia / VELOCIDADE_KMH * 60)
    );

    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const atual = await client.query(`
        SELECT e.id, a.status
        FROM entregas e
        JOIN agendamentos a ON a.id = e.agendamento_id
        WHERE e.id = $1
        FOR UPDATE OF e, a
      `, [dados.entrega_id]);

      if (
        !atual.rowCount ||
        !['CONFIRMADA', 'EM_PREPARACAO', 'EM_ENTREGA']
          .includes(atual.rows[0].status)
      ) {
        throw erroHttp(
          409,
          'O agendamento mudou de situação durante o planejamento'
        );
      }

      const duplicada = await client.query(`
        SELECT id
        FROM rotas
        WHERE entrega_id = $1
      `, [dados.entrega_id]);

      if (duplicada.rowCount) {
        throw erroHttp(409, 'Esta entrega já possui uma rota');
      }

      const gravada = await client.query(`
        INSERT INTO rotas (
          entrega_id,
          origem_latitude,
          origem_longitude,
          destino_latitude,
          destino_longitude,
          distancia_estimada_km,
          tempo_estimado_min
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING *
      `, [
        dados.entrega_id,
        origem.latitude,
        origem.longitude,
        destino.latitude,
        destino.longitude,
        distanciaKm,
        tempoMin
      ]);

      await client.query('COMMIT');

      return res.status(201).json({
        mensagem: 'Planejamento estimado registrado',
        rota: gravada.rows[0],
        estimativa: {
          metodo: 'Haversine - distância em linha reta',
          velocidade_referencia_kmh: VELOCIDADE_KMH,
          distancia_km: distanciaKm,
          tempo_min: tempoMin,
          simulacao: true,
          rastreamento_tempo_real: false
        },
        fonte: fonteDestino
      });

    } catch (erro) {
      await client.query('ROLLBACK');
      throw erro;

    } finally {
      client.release();
    }

  } catch (erro) {
    if (erro.status) {
      return res.status(erro.status).json({
        erro: erro.message
      });
    }

    console.error('Planejamento de rota:', erro);

    return res.status(500).json({
      erro: 'Não foi possível planejar a rota'
    });
  }
});


router.post('/consultar-endereco', async (req, res) => {
  try {
    if (process.env.GEOCODE_MODO_DEMONSTRACAO !== 'true') {
      return res.status(403).json({ erro: 'Geocodificação habilitada somente no modo de demonstração' });
    }
    const cep = String(req.body?.cep || '').replace(/\D/g, '');
    const numero = String(req.body?.numero || '').trim();

    if (!/^\d{8}$/.test(cep)) {
      return res.status(400).json({
        erro: 'Informe um CEP válido com 8 dígitos'
      });
    }

    if (!numero || numero.length > 20) {
      return res.status(400).json({
        erro: 'Informe o número do imóvel manualmente'
      });
    }

    const resposta = await fetch(
      `https://viacep.com.br/ws/${cep}/json/`,
      { signal: AbortSignal.timeout(10000) }
    );

    if (!resposta.ok) {
      return res.status(502).json({
        erro: 'Falha na consulta do CEP'
      });
    }

    const dados = await resposta.json();

    if (
      dados.erro ||
      !dados.logradouro ||
      !dados.localidade ||
      !dados.uf
    ) {
      return res.status(422).json({
        erro: 'CEP não encontrado ou sem logradouro completo'
      });
    }

    const endereco = {
      cep,
      logradouro: dados.logradouro,
      numero,
      bairro: dados.bairro || '',
      cidade: dados.localidade,
      estado: dados.uf
    };

    try {
      const coordenadas = await geocodificar({
        rua: `${endereco.logradouro}, ${numero}`,
        cidade: endereco.cidade,
        estado: endereco.estado,
        cep
      }, numero);

      return res.json({
        endereco,
        latitude: coordenadas.latitude,
        longitude: coordenadas.longitude,
        localizacao_confirmada: true,
        metodo: 'GEOCODIFICACAO_AUTOMATICA'
      });

    } catch (erro) {
      if (erro.status === 422) {
        return res.status(422).json({
          erro: 'CEP localizado, mas número não confirmado no mapa',
          endereco,
          localizacao_confirmada: false,
          requer_confirmacao_manual: true
        });
      }

      throw erro;
    }

  } catch (erro) {
    console.error('Consulta de endereço:', erro);

    return res.status(502).json({
      erro: 'Não foi possível consultar o endereço'
    });
  }
});


module.exports = router;
