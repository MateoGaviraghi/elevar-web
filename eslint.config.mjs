// ESLint 9 con la configuración nueva (Next 16 quitó `next lint`). Misma regla que el viejo
// .eslintrc.json: next/core-web-vitals.
import nextVitals from "eslint-config-next/core-web-vitals";

const config = [
  ...nextVitals,
  // Reglas nuevas de eslint-plugin-react-hooks 7 (para el React Compiler) que el .eslintrc viejo no tenía:
  // 58 errores en código que ya funciona (25 del sitio, 33 del panel). Quedan como aviso para no mezclar el
  // paso a Next 16 con reescribir hooks; arreglarlas es otro trabajo (sitio: chat del sitio; panel: chat del panel).
  {
    rules: {
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/use-memo": "warn",
      "react-hooks/immutability": "warn",
    },
  },
  { ignores: [".next/**", ".next-viejo-*/**", "node_modules/**", "playwright-report/**", "test-results/**"] },
];

export default config;
