import termos from "./termos.md?raw";
import privacidade from "./privacidade.md?raw";
import cookies from "./cookies.md?raw";

export const DOCUMENTOS = {
  termos: { titulo: "Termos de Uso", caminho: "/termos", texto: termos },
  privacidade: { titulo: "Política de Privacidade", caminho: "/privacidade", texto: privacidade },
  cookies: { titulo: "Aviso de Cookies", caminho: "/cookies", texto: cookies },
};
