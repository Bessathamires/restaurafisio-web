document.addEventListener('DOMContentLoaded', () => {
  const API = 'http://localhost:3000';

  const form = document.querySelector('#evolution-form');
  const patientSelect = document.querySelector('#patient');
  const feedback = document.querySelector('#form-feedback');
  const dateInput = document.querySelector('#date');
  const submitButton = form.querySelector('[type="submit"]');

  // Exibir mensagens
  function showFeedback(message, type) {
    feedback.textContent = message;
    feedback.className = `form-feedback evolution-full ${type}`;
  }

  // Carregar pacientes do PostgreSQL pela API
  async function renderPatients() {
    try {
      const response = await authFetch(`${API}/pacientes`);

      if (!response.ok) {
        throw new Error('Erro ao consultar pacientes.');
      }

      const patients = await response.json();

      patientSelect.innerHTML =
        '<option value="">Selecione um paciente</option>';

      patients.forEach(patient => {
        const option = document.createElement('option');

        option.value = patient.id;
        option.textContent = patient.nome;

        patientSelect.appendChild(option);
      });

      if (patients.length === 0) {
        showFeedback('Nenhum paciente cadastrado.', 'error');
      }

    } catch (error) {
      showFeedback('Não foi possível carregar os pacientes.', 'error');
    }
  }

  // Preencher a data atual
  function setCurrentDate() {
    const today = new Date();

    const localDate = new Date(
      today.getTime() - today.getTimezoneOffset() * 60000
    ).toISOString().split('T')[0];

    dateInput.value = localDate;
  }

  // Validar e registrar evolução
  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const requiredFields = form.querySelectorAll('[required]');

    const invalidField = Array.from(requiredFields).find(
      field => !field.value.trim()
    );

    if (invalidField) {
      showFeedback('Preencha todos os campos obrigatórios.', 'error');
      invalidField.focus();
      return;
    }

    const evolutionData = {
      paciente_id: Number(patientSelect.value),
      data_atendimento: dateInput.value,
      profissional: document.querySelector('#professional').value.trim(),
      condicao_clinica: document.querySelector('#condition').value.trim(),
      condutas: document.querySelector('#procedures').value.trim(),
      resposta_tratamento: document.querySelector('#response').value.trim(),
      intercorrencias: document.querySelector('#complications').value.trim(),
      observacoes: document.querySelector('#observations').value.trim()
    };

    submitButton.disabled = true;

    try {
      const response = await fetch(`${API}/evolucoes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${sessionStorage.getItem('token')}`
        },
        body: JSON.stringify(evolutionData)
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.erro || 'Erro ao registrar evolução.');
      }

      form.reset();
      setCurrentDate();

      // Manter o paciente selecionado após salvar
      patientSelect.value = String(evolutionData.paciente_id);

      showFeedback('Evolução registrada com sucesso!', 'success');

      // Atualizar automaticamente o histórico
      await loadHistory();

    } catch (error) {
      showFeedback(error.message, 'error');
    } finally {
      submitButton.disabled = false;
    }
  });

  // Consultar histórico de evoluções
  const history = document.querySelector('#evolution-history');
  const historyFeedback = document.querySelector('#history-feedback');

  async function loadHistory() {
    const patientId = patientSelect.value;

    history.innerHTML = '';

    if (!patientId) {
      historyFeedback.textContent =
        'Selecione um paciente para consultar seu histórico.';
      return;
    }

    historyFeedback.textContent = 'Carregando histórico...';

    try {
      // Consulta com autenticação
      const response = await authFetch(
        `${API}/evolucoes/${patientId}`
      );

      if (!response.ok) {
        throw new Error('Erro ao consultar histórico.');
      }

      const evolutions = await response.json();

      if (patientSelect.value !== patientId) return;

      if (evolutions.length === 0) {
        historyFeedback.textContent =
          'Nenhuma evolução registrada para este paciente.';
        return;
      }

      historyFeedback.textContent =
        `${evolutions.length} evolução(ões) encontrada(s).`;

      evolutions.forEach(evolution => {
        const card = document.createElement('article');
        card.className = 'evolution-card';

        const date = evolution.data_atendimento
          .split('T')[0]
          .split('-')
          .reverse()
          .join('/');

        const title = document.createElement('h3');
        title.textContent = `Atendimento: ${date}`;

        card.appendChild(title);

        const information = [
          ['Profissional', evolution.profissional],
          ['Condição clínica', evolution.condicao_clinica],
          ['Condutas', evolution.condutas],
          ['Resposta ao tratamento', evolution.resposta_tratamento],
          ['Intercorrências', evolution.intercorrencias],
          ['Observações', evolution.observacoes]
        ];

        information.forEach(([label, value]) => {
          const paragraph = document.createElement('p');
          const strong = document.createElement('strong');

          strong.textContent = `${label}: `;

          paragraph.append(
            strong,
            document.createTextNode(value || 'Não informado')
          );

          card.appendChild(paragraph);
        });

        history.appendChild(card);
      });

    } catch (error) {
      if (patientSelect.value === patientId) {
        historyFeedback.textContent =
          'Não foi possível consultar o histórico.';
      }
    }
  }

  // Consultar histórico ao selecionar um paciente
  patientSelect.addEventListener('change', loadHistory);

  // Limpar histórico ao redefinir o formulário
  form.addEventListener('reset', () => {
    history.innerHTML = '';
    historyFeedback.textContent =
      'Selecione um paciente para consultar seu histórico.';
  });

  setCurrentDate();
  renderPatients();
});