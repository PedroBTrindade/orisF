import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

// Páginas públicas (sem login)
import Login from '../pages/Login/Login';
import Cadastro from '../pages/Cadastro/Cadastro';

// Páginas do usuário (requerem login)
import Home from '../pages/Home/Home';
import Jornada from '../pages/Jornada/Jornada';
import Configuracoes from '../pages/Configuracoes/Configuracoes';

// Páginas do admin (requerem admin)
import AdminDashboard from '../pages/Admin/AdminDashboard';

// Página do dispositivo IoT simulado (tablet de reações)
import Dispositivo from '../pages/Dispositivo/Dispositivo';

/**
 * Página inicial de cada tipo de conta.
 */
function destinoInicial({ eAdmin, eDispositivo }) {
  if (eAdmin) return '/admin';
  if (eDispositivo) return '/reacoes';
  return '/home';
}

/**
 * RotaProtegida: redireciona para login se o usuário não estiver autenticado.
 */
function RotaProtegida({ children }) {
  const { estaLogado, eDispositivo } = useAuth();

  if (!estaLogado) {
    return <Navigate to="/login" replace />;
  }

  // A conta do tablet só enxerga a tela de reações
  if (eDispositivo) {
    return <Navigate to="/reacoes" replace />;
  }

  return children;
}

/**
 * RotaDispositivo: acessível apenas pela conta do tablet ("reacoes").
 */
function RotaDispositivo({ children }) {
  const { estaLogado, eDispositivo } = useAuth();

  if (!estaLogado) return <Navigate to="/login" replace />;
  if (!eDispositivo) return <Navigate to="/home" replace />;

  return children;
}

/**
 * RotaAdmin: redireciona para home se o usuário não for administrador.
 */
function RotaAdmin({ children }) {
  const { estaLogado, eAdmin, eDispositivo } = useAuth();

  if (!estaLogado) return <Navigate to="/login" replace />;
  if (eDispositivo) return <Navigate to="/reacoes" replace />;
  if (!eAdmin) return <Navigate to="/home" replace />;

  return children;
}

/**
 * RotaPublica: redireciona para a página correta se já estiver logado.
 * Admin vai para /admin, usuário comum vai para /home.
 */
function RotaPublica({ children }) {
  const auth = useAuth();

  if (auth.estaLogado) {
    return <Navigate to={destinoInicial(auth)} replace />;
  }

  return children;
}

/**
 * AppRoutes: define todas as rotas da aplicação ORIS.
 */
export default function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Rota raiz — redireciona conforme estado de login */}
        <Route path="/" element={<Navigate to="/login" replace />} />

        {/* Rotas públicas (sem autenticação) */}
        <Route
          path="/login"
          element={
            <RotaPublica>
              <Login />
            </RotaPublica>
          }
        />
        <Route
          path="/cadastro"
          element={
            <RotaPublica>
              <Cadastro />
            </RotaPublica>
          }
        />

        {/* Rotas do usuário comum */}
        <Route
          path="/home"
          element={
            <RotaProtegida>
              <Home />
            </RotaProtegida>
          }
        />
        <Route
          path="/jornada"
          element={
            <RotaProtegida>
              <Jornada />
            </RotaProtegida>
          }
        />
        <Route
          path="/configuracoes"
          element={
            <RotaProtegida>
              <Configuracoes />
            </RotaProtegida>
          }
        />

        {/* Rota do dispositivo IoT simulado (tablet) */}
        <Route
          path="/reacoes"
          element={
            <RotaDispositivo>
              <Dispositivo />
            </RotaDispositivo>
          }
        />

        {/* Rotas do administrador */}
        <Route
          path="/admin"
          element={
            <RotaAdmin>
              <AdminDashboard />
            </RotaAdmin>
          }
        />

        {/* Rota 404 — qualquer URL não mapeada volta para login */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
