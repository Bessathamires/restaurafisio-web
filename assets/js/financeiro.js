const API_FINANCEIRO = 'http://localhost:3000';

const usuario = JSON.parse(
  sessionStorage.getItem('usuario') || 'null'
);

const form = document.getElementById('financeiro-form');
const paciente = document.getElementById('paciente');
const lista = document.getElementById('financeiro-lista');
const feedback = document.getElementById('feedback');

// Carregar pacientes cadastrados
async function carregarPacientes() {
  try {
    const response = await authFetch(`${API_FINANCEIRO}/pacientes`);

    if (!response.ok) throw new Error();

    const pacientes = await response.json();

    pacientes.forEach(p => {
      const option = document.createElement('option');
      option.value = p.id;
      option.textContent = p.nome;
      paciente.appendChild(option);
    });

  } catch (error) {
    feedback.textContent = 'Erro ao carregar pacientes.';
  }
}

// Listar registros financeiros
async function carregarFinanceiro() {
  try {
    const response = await authFetch(`${API_FINANCEIRO}/financeiro`);

    if (!response.ok) throw new Error();

    const registros = await response.json();

    lista.innerHTML = '';

    registros.forEach(registro => {
      const tr = document.createElement('tr');

      const valores = [
        registro.paciente,
        Number(registro.valor).toLocaleString('pt-BR', {
          style: 'currency',
          currency: 'BRL'
        }),
        registro.data_atendimento.split('-').reverse().join('/'),
        registro.status === 'pago' ? 'Pago' : 'Pendente'
      ];

      valores.forEach(valor => {
        const td = document.createElement('td');
        td.textContent = valor;
        tr.appendChild(td);
      });

      const acao = document.createElement('td');
      const botao = document.createElement('button');

      botao.textContent = registro.status === 'pago'
        ? 'Marcar pendente'
        : 'Marcar pago';

      botao.addEventListener('click', () => {
        atualizarStatus(
          registro.id,
          registro.status === 'pago' ? 'pendente' : 'pago'
        );
      });

      acao.appendChild(botao);
      tr.appendChild(acao);
      lista.appendChild(tr);
    });

  } catch (error) {
    feedback.textContent = 'Erro ao consultar registros financeiros.';
  }
}

// Cadastrar registro financeiro
form.addEventListener('submit', async event => {
  event.preventDefault();

  const dados = {
    paciente_id: Number(paciente.value),
    valor: Number(document.getElementById('valor').value),
    data_atendimento: document.getElementById('data').value,
    status: document.getElementById('status').value
  };

  try {
    const response = await authFetch(`${API_FINANCEIRO}/financeiro`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(dados)
    });

    const resultado = await response.json();

    if (!response.ok) {
      feedback.textContent = resultado.erro;
      return;
    }

    feedback.textContent = resultado.mensagem;

    form.reset();
    await carregarFinanceiro();

  } catch (error) {
    feedback.textContent = 'Erro ao salvar registro financeiro.';
  }
});

// Atualizar status do pagamento
async function atualizarStatus(id, status) {
  try {
    const response = await authFetch(
      `${API_FINANCEIRO}/financeiro/${id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ status })
      }
    );

    const resultado = await response.json();

    if (!response.ok) {
      feedback.textContent = resultado.erro;
      return;
    }

    feedback.textContent = resultado.mensagem;
    await carregarFinanceiro();

  } catch (error) {
    feedback.textContent = 'Erro ao atualizar pagamento.';
  }
}

// Permitir acesso somente ao gestor
if (!usuario) {
  logout();
} else if (usuario.perfil !== 'gestor') {
  alert('Acesso exclusivo ao perfil gestor.');
  window.location.replace('../index.html');
} else {
  carregarPacientes();
  carregarFinanceiro();
}