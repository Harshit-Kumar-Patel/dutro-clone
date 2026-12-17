/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APPROVALS?: string;
  readonly VITE_SELF_SERVE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
