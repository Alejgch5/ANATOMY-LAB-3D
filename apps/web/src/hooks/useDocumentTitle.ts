import { useEffect } from 'react';

const APP_NAME = 'ANATOMY LAB 3D';

export function useDocumentTitle(title?: string): void {
  useEffect(() => {
    document.title = title ? `${title} · ${APP_NAME}` : APP_NAME;
  }, [title]);
}
