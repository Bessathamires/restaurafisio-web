require('dotenv').config();

const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors({
  origin: [
    'http://127.0.0.1:5500',
    'http://localhost:5500'
  ]
}));

app.use(express.json());

// Conexão com PostgreSQL
const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME
});

// Testar conexão com o banco
app.get('/', async (req, res) => {
  try {
    await pool.query('SELECT NOW()');

    res.send('RestauraFisio+ conectado ao PostgreSQL!');
  } catch (error) {
    console.error('Erro na conexão:', error.message);
    res.status(500).send('Erro ao conectar ao banco de dados.');
  }
});
// Verificar autenticação
function autenticar(req, res, next) {
  const authorization = req.headers.authorization;

  if (!authorization || !authorization.startsWith('Bearer ')) {
    return res.status(401).json({
      erro: 'Acesso não autorizado.'
    });
  }

  const token = authorization.split(' ')[1];

  try {
    req.usuario = jwt.verify(
      token,
      process.env.JWT_SECRET,
      { algorithms: ['HS256'] }
    );

    next();

  } catch (error) {
    return res.status(401).json({
      erro: 'Token inválido ou expirado.'
    });
  }
}

// Verificar permissões por perfil
function autorizar(...perfis) {
  return (req, res, next) => {
    if (!req.usuario || !perfis.includes(req.usuario.perfil)) {
      return res.status(403).json({
        erro: 'Você não possui permissão para esta operação.'
      });
    }

    next();
  };
}
// Autenticação de usuários
app.post('/login', async (req, res) => {
  const { email, senha } = req.body;

  if (
    typeof email !== 'string' ||
    typeof senha !== 'string' ||
    !email.trim() ||
    !senha
  ) {
    return res.status(400).json({
      erro: 'Informe o e-mail e a senha.'
    });
  }

  try {
    const resultado = await pool.query(
      `SELECT id, nome, email, senha_hash, perfil
       FROM usuarios
       WHERE email = $1 AND ativo = TRUE`,
      [email.trim().toLowerCase()]
    );

    const usuario = resultado.rows[0];

    if (!usuario) {
      return res.status(401).json({
        erro: 'E-mail ou senha inválidos.'
      });
    }

    const senhaValida = await bcrypt.compare(
      senha,
      usuario.senha_hash
    );

    if (!senhaValida) {
      return res.status(401).json({
        erro: 'E-mail ou senha inválidos.'
      });
    }

    const token = jwt.sign(
      {
        id: usuario.id,
        perfil: usuario.perfil
      },
      process.env.JWT_SECRET,
      {
        algorithm: 'HS256',
        expiresIn: '2h'
      }
    );

    res.json({
      mensagem: 'Login realizado com sucesso!',
      token,
      usuario: {
        id: usuario.id,
        nome: usuario.nome,
        email: usuario.email,
        perfil: usuario.perfil
      }
    });

  } catch (error) {
    console.error('Erro no login:', error.message);

    res.status(500).json({
      erro: 'Não foi possível realizar o login.'
    });
  }
});
// Registrar evolução fisioterapêutica
app.post('/evolucoes', autenticar, autorizar('gestor', 'fisioterapeuta'), async (req, res) => {
  const {
    paciente_id,
    data_atendimento,
    profissional,
    condicao_clinica,
    condutas,
    resposta_tratamento,
    intercorrencias,
    observacoes
  } = req.body;

  if (
    !Number.isInteger(paciente_id) ||
    paciente_id <= 0 ||
    !data_atendimento ||
    !profissional?.trim() ||
    !condicao_clinica?.trim() ||
    !condutas?.trim() ||
    !resposta_tratamento?.trim()
  ) {
    return res.status(400).json({
      erro: 'Preencha todos os campos obrigatórios.'
    });
  }

  let client;

  try {
    client = await pool.connect();

    await client.query('BEGIN');

    // Registrar atendimento
    const atendimento = await client.query(
      `INSERT INTO atendimentos
       (paciente_id, data_atendimento, status)
       VALUES ($1, $2, $3)
       RETURNING id`,
      [paciente_id, data_atendimento, 'realizado']
    );

    // Registrar evolução
    const resultado = await client.query(
      `INSERT INTO evolucoes
       (paciente_id, data_atendimento, profissional,
        condicao_clinica, condutas, resposta_tratamento,
        intercorrencias, observacoes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [
        paciente_id,
        data_atendimento,
        profissional,
        condicao_clinica,
        condutas,
        resposta_tratamento,
        intercorrencias || null,
        observacoes || null
      ]
    );

    await client.query('COMMIT');

    res.status(201).json({
      mensagem: 'Evolução registrada com sucesso!',
      id: resultado.rows[0].id,
      atendimento_id: atendimento.rows[0].id
    });

  } catch (error) {
    if (client) {
      await client.query('ROLLBACK').catch(console.error);
    }

    console.error('Erro ao registrar evolução:', error.message);

    res.status(500).json({
      erro: 'Não foi possível registrar o atendimento e a evolução.'
    });

  } finally {
    if (client) {
      client.release();
    }
  }
});
// Consultar evoluções de um paciente
app.get('/evolucoes/:paciente_id', autenticar, autorizar('gestor', 'fisioterapeuta'), async (req, res) => {
  const pacienteId = Number(req.params.paciente_id);

  if (!Number.isInteger(pacienteId) || pacienteId <= 0) {
    return res.status(400).json({
      erro: 'ID do paciente inválido.'
    });
  }

  try {
    const resultado = await pool.query(
      `SELECT * FROM evolucoes
       WHERE paciente_id = $1
       ORDER BY data_atendimento DESC, id DESC`,
      [pacienteId]
    );

    res.json(resultado.rows);
  } catch (error) {
    console.error('Erro ao consultar evoluções:', error.message);

    res.status(500).json({
      erro: 'Não foi possível consultar as evoluções.'
    });
  }
});
// // Listar pacientes
app.get('/pacientes', autenticar, autorizar('gestor', 'fisioterapeuta'), async (req, res) => {
  try {
    const resultado = await pool.query(
      `SELECT id, nome, cpf,
       TO_CHAR(data_nascimento, 'YYYY-MM-DD') AS data_nascimento,
       telefone
       FROM pacientes ORDER BY nome`
    );

    res.json(resultado.rows);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({
      erro: 'Não foi possível consultar os pacientes.'
    });
  }
});

// Cadastrar paciente
app.post('/pacientes', autenticar, autorizar('gestor'), async (req, res) => {
  const { nome, cpf, data_nascimento, telefone } = req.body;

  if (!nome?.trim() || !cpf?.trim() || !data_nascimento) {
    return res.status(400).json({
      erro: 'Preencha os campos obrigatórios.'
    });
  }

  try {
    const resultado = await pool.query(
      `INSERT INTO pacientes
       (nome, cpf, data_nascimento, telefone)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [nome, cpf, data_nascimento, telefone || null]
    );

    res.status(201).json({
      mensagem: 'Paciente cadastrado com sucesso!',
      id: resultado.rows[0].id
    });
  } catch (error) {
    console.error(error.message);

    if (error.code === '23505') {
      return res.status(409).json({
        erro: 'CPF já cadastrado.'
      });
    }

    res.status(500).json({
      erro: 'Não foi possível cadastrar o paciente.'
    });
  }
});

// Atualizar paciente
app.put('/pacientes/:id', autenticar, autorizar('gestor'), async (req, res) => {
  const { id } = req.params;
  const { nome, cpf, data_nascimento, telefone } = req.body;

  if (!nome?.trim() || !cpf?.trim() || !data_nascimento) {
    return res.status(400).json({
      erro: 'Preencha os campos obrigatórios.'
    });
  }

  try {
    const resultado = await pool.query(
      `UPDATE pacientes
       SET nome = $1, cpf = $2,
       data_nascimento = $3, telefone = $4
       WHERE id = $5`,
      [nome, cpf, data_nascimento, telefone || null, id]
    );

    if (resultado.rowCount === 0) {
      return res.status(404).json({
        erro: 'Paciente não encontrado.'
      });
    }

    res.json({
      mensagem: 'Paciente atualizado com sucesso!'
    });
  } catch (error) {
    console.error(error.message);

    if (error.code === '23505') {
      return res.status(409).json({
        erro: 'CPF já cadastrado.'
      });
    }

    res.status(500).json({
      erro: 'Não foi possível atualizar o paciente.'
    });
  }
});

// Excluir paciente
app.delete('/pacientes/:id', autenticar, autorizar('gestor'), async (req, res) => {
  try {
    const resultado = await pool.query(
      'DELETE FROM pacientes WHERE id = $1',
      [req.params.id]
    );

    if (resultado.rowCount === 0) {
      return res.status(404).json({
        erro: 'Paciente não encontrado.'
      });
    }

    res.json({
      mensagem: 'Paciente excluído com sucesso!'
    });
  } catch (error) {
    console.error(error.message);

    if (error.code === '23503') {
      return res.status(409).json({
        erro: 'Paciente possui registros vinculados e não pode ser excluído.'
      });
    }

    res.status(500).json({
      erro: 'Não foi possível excluir o paciente.'
    });
  }
});
// Listar registros financeiros
app.get('/financeiro', autenticar, autorizar('gestor'), async (req, res) => {
  try {
    const resultado = await pool.query(`
      SELECT f.id, p.nome AS paciente, f.valor,
      TO_CHAR(f.data_atendimento, 'YYYY-MM-DD') AS data_atendimento,
      f.status
      FROM financeiro f
      JOIN pacientes p ON p.id = f.paciente_id
      ORDER BY f.id DESC
    `);

    res.json(resultado.rows);

  } catch (error) {
    console.error(error.message);
    res.status(500).json({
      erro: 'Não foi possível consultar os registros financeiros.'
    });
  }
});

// Cadastrar registro financeiro
app.post('/financeiro', autenticar, autorizar('gestor'), async (req, res) => {
  const { paciente_id, valor, data_atendimento, status } = req.body;

  if (
    !Number.isInteger(paciente_id) ||
    paciente_id <= 0 ||
    typeof valor !== 'number' ||
    !Number.isFinite(valor) ||
    valor <= 0 ||
    valor > 99999999.99 ||
    !data_atendimento ||
    !['pago', 'pendente'].includes(status)
  ) {
    return res.status(400).json({
      erro: 'Preencha corretamente todos os campos.'
    });
  }

  try {
    const resultado = await pool.query(
      `INSERT INTO financeiro
       (paciente_id, valor, data_atendimento, status)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [paciente_id, valor, data_atendimento, status]
    );

    res.status(201).json({
      mensagem: 'Registro financeiro cadastrado com sucesso!',
      id: resultado.rows[0].id
    });

  } catch (error) {
    console.error(error.message);
    res.status(500).json({
      erro: 'Não foi possível cadastrar o registro financeiro.'
    });
  }
});

// Atualizar status do pagamento
app.patch('/financeiro/:id', autenticar, autorizar('gestor'), async (req, res) => {
  const id = Number(req.params.id);
  const { status } = req.body;

  if (
    !Number.isInteger(id) ||
    id <= 0 ||
    !['pago', 'pendente'].includes(status)
  ) {
    return res.status(400).json({
      erro: 'ID ou status inválido.'
    });
  }

  try {
    const resultado = await pool.query(
      'UPDATE financeiro SET status = $1 WHERE id = $2',
      [status, id]
    );

    if (resultado.rowCount === 0) {
      return res.status(404).json({
        erro: 'Registro financeiro não encontrado.'
      });
    }

    res.json({
      mensagem: 'Status atualizado com sucesso!'
    });

  } catch (error) {
    console.error(error.message);
    res.status(500).json({
      erro: 'Não foi possível atualizar o pagamento.'
    });
  }
});
app.listen(PORT, () => {
  console.log(`Servidor rodando na porta ${PORT}`);
});