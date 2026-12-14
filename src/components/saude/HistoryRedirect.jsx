import { Navigate, useLocation } from "react-router-dom";

// O histórico agora mora na tela Saúde; os endereços antigos continuam funcionando.
const HistoryRedirect = () => {
  const { search } = useLocation();
  return <Navigate to={{ pathname: "/saude", search, hash: "#historico" }} replace />;
};

export default HistoryRedirect;
