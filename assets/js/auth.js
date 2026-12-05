const AUTH_API = 'http://localhost:3000';
const LOGIN_URL = new URL('../../login.html', document.currentScript.src).href;
const DASHBOARD_URL = new URL('../../index.html', document.currentScript.src).href;

const loginForm = document.getElementById('login-form');

// Realizar login
if (loginForm) {
  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const email = document.getElementById('email').value.trim();
    const senha = document.getElementById('senha').value;
    const feedback = document.getElementById('feedback');

    try {
      const response = await fetch(`${AUTH_API}/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ email, senha })
      });

      const data = await response.json();

      if (!response.ok) {
        feedback.textContent = data.erro;
        return;
      }

      sessionStorage.setItem('token', data.token);
      sessionStorage.setItem('usuario', JSON.stringify(data.usuario));

      window.location.href = DASHBOARD_URL;

    } catch (error) {
      feedback.textContent = 'Não foi possível conectar ao servidor.';
    }
  });
} else {
  // Proteger páginas internas
  if (!sessionStorage.getItem('token')) {
    window.location.replace(LOGIN_URL);
  }
}

// Realizar requisições autenticadas
async function authFetch(url, options = {}) {
  const token = sessionStorage.getItem('token');
  const headers = new Headers(options.headers || {});

  headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(url, {
    ...options,
    headers
  });

  if (response.status === 401) {
    logout();
    throw new Error('Sessão inválida ou expirada.');
  }

  return response;
}

// Encerrar sessão
function logout() {
  sessionStorage.removeItem('token');
  sessionStorage.removeItem('usuario');

  window.location.replace(LOGIN_URL);
}