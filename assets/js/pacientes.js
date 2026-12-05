document.addEventListener('DOMContentLoaded', () => {
  const API = 'http://localhost:3000/pacientes';

  const form = document.querySelector('#patient-form');

  const fields = {
    name: document.querySelector('#patient-name'),
    cpf: document.querySelector('#patient-cpf'),
    birthDate: document.querySelector('#patient-birth-date'),
    phone: document.querySelector('#patient-phone')
  };

  const search = document.querySelector('#patient-search');
  const count = document.querySelector('#patient-count');
  const emptyState = document.querySelector('#empty-state');
  const emptyStateTitle = document.querySelector('#empty-state-title');
  const emptyStateMessage = document.querySelector('#empty-state-message');
  const list = document.querySelector('#patient-list-items');
  const feedback = document.querySelector('#form-feedback');
  const formPanel = document.querySelector('#patient-form-panel');
  const formModeLabel = document.querySelector('#form-mode-label');
  const formTitle = document.querySelector('#form-title');
  const submitButton = document.querySelector('#form-submit');

  let editingId = null;
  let patients = [];

  const showFeedback = (message, type) => {
    feedback.textContent = message;
    feedback.className = `form-feedback ${type}`;
  };

  const normalize = (value) =>
    String(value || '').toLocaleLowerCase('pt-BR').trim();

  const formatBirthDate = (date) => {
    if (!date) return '-';
    const [year, month, day] = date.split('-');
    return `${day}/${month}/${year}`;
  };

  // Consultar pacientes pela API
  async function loadPatients() {
    try {
      const response = await authFetch(API);

      if (!response.ok) {
        throw new Error('Erro ao consultar pacientes.');
      }

      const data = await response.json();

      patients = data.map(patient => ({
        id: patient.id,
        name: patient.nome,
        cpf: patient.cpf,
        birthDate: patient.data_nascimento,
        phone: patient.telefone || ''
      }));

      renderPatients();

    } catch (error) {
      showFeedback('Não foi possível carregar os pacientes.', 'error');
    }
  }

  const getFilteredPatients = () => {
    const query = normalize(search.value);

    return patients.filter(patient =>
      normalize(patient.name).includes(query) ||
      normalize(patient.cpf).includes(query)
    );
  };

  const renderPatients = () => {
    const filteredPatients = getFilteredPatients();

    const patientLabel =
      patients.length === 1 ? 'paciente' : 'pacientes';

    count.textContent = `${patients.length} ${patientLabel}`;
    emptyState.hidden = filteredPatients.length > 0;
    list.innerHTML = '';

    if (patients.length === 0) {
      emptyStateTitle.textContent = 'Nenhum paciente cadastrado';
      emptyStateMessage.textContent =
        'Os pacientes cadastrados aparecerão nesta área.';
    } else if (filteredPatients.length === 0) {
      emptyStateTitle.textContent = 'Paciente não encontrado';
      emptyStateMessage.textContent =
        'Nenhum paciente corresponde à busca informada.';
    }

    filteredPatients.forEach(patient => {
      const card = document.createElement('article');
      card.className = 'patient-card';

      const name = document.createElement('h3');
      name.textContent = patient.name;

      const details = document.createElement('div');
      details.className = 'patient-card-details';

      const data = [
        ['CPF', patient.cpf],
        ['Data de nascimento', formatBirthDate(patient.birthDate)],
        ['Telefone/WhatsApp', patient.phone]
      ];

      data.forEach(([label, value]) => {
        const detail = document.createElement('div');
        detail.className = 'patient-card-detail';

        const term = document.createElement('span');
        term.className = 'patient-card-label';
        term.textContent = label;

        const description = document.createElement('span');
        description.className = 'patient-card-value';
        description.textContent = value;

        detail.append(term, description);
        details.append(detail);
      });

      const actions = document.createElement('div');
      actions.className = 'patient-card-actions';

      actions.innerHTML = `
        <button class="card-action edit-action"
          type="button"
          data-action="edit"
          data-id="${patient.id}">Editar</button>

        <button class="card-action delete-action"
          type="button"
          data-action="delete"
          data-id="${patient.id}">Excluir</button>
      `;

      card.append(name, details, actions);
      list.append(card);
    });
  };

  const resetFormMode = () => {
    editingId = null;
    formPanel.classList.remove('is-editing');
    formModeLabel.textContent = 'Cadastro inicial';
    formTitle.textContent = 'Dados do paciente';
    submitButton.textContent = 'Cadastrar paciente';
  };

  const startEditing = (patient) => {
    editingId = patient.id;

    fields.name.value = patient.name;
    fields.cpf.value = patient.cpf;
    fields.birthDate.value = patient.birthDate;
    fields.phone.value = patient.phone;

    formPanel.classList.add('is-editing');
    formModeLabel.textContent = 'Modo de edição';
    formTitle.textContent = 'Editar paciente';
    submitButton.textContent = 'Salvar alterações';

    document.querySelector('.new-patient').open = true;
    fields.name.focus();
  };

  const clearValidation = () => {
    Object.values(fields).forEach(field => {
      field.classList.remove('input-error');
      field.removeAttribute('aria-invalid');
    });
  };

  search.addEventListener('input', renderPatients);

  // Cadastrar ou atualizar paciente
  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const requiredFields = Object.values(fields);
    const emptyField = requiredFields.find(
      field => !field.value.trim()
    );

    requiredFields.forEach(field => {
      field.classList.toggle('input-error', !field.value.trim());
      field.removeAttribute('aria-invalid');
    });

    if (emptyField) {
      emptyField.setAttribute('aria-invalid', 'true');
      showFeedback('Preencha todos os campos obrigatórios.', 'error');
      emptyField.focus();
      return;
    }

    const patientData = {
      nome: fields.name.value.trim(),
      cpf: fields.cpf.value.trim(),
      data_nascimento: fields.birthDate.value,
      telefone: fields.phone.value.trim()
    };

    const url = editingId ? `${API}/${editingId}` : API;
    const method = editingId ? 'PUT' : 'POST';

    submitButton.disabled = true;

    try {
      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(patientData)
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.erro || 'Erro ao salvar paciente.');
      }

      showFeedback(result.mensagem, 'success');

      form.reset();
      clearValidation();
      resetFormMode();

      await loadPatients();

    } catch (error) {
      showFeedback(error.message, 'error');
    } finally {
      submitButton.disabled = false;
    }
  });

  // Editar ou excluir paciente
  list.addEventListener('click', async (event) => {
    const actionButton = event.target.closest('[data-action]');

    if (!actionButton) return;

    const patient = patients.find(
      item => item.id === Number(actionButton.dataset.id)
    );

    if (!patient) return;

    if (actionButton.dataset.action === 'edit') {
      startEditing(patient);
      return;
    }

    if (!confirm('Deseja realmente excluir este paciente?')) {
      return;
    }

    try {
      const response = await fetch(`${API}/${patient.id}`, {
        method: 'DELETE'
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.erro || 'Erro ao excluir paciente.');
      }

      if (editingId === patient.id) {
        form.reset();
        clearValidation();
        resetFormMode();
      }

      showFeedback(result.mensagem, 'success');

      await loadPatients();

    } catch (error) {
      showFeedback(error.message, 'error');
    }
  });

  loadPatients();
});