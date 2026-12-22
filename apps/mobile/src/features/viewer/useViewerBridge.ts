import {
  type BridgeCommand,
  type BridgeEvent,
  type BridgeState,
  commandScript,
  decodeEvent,
} from '@anatomy-lab/viewer-bridge/protocol';
import { useCallback, useRef, useState } from 'react';
import type { WebView, WebViewMessageEvent } from 'react-native-webview';

export interface BridgeStatus {
  ready: boolean;
  webgl: boolean | null;
  state: BridgeState | null;
  error: { code: string; message: string } | null;
  loaded: boolean;
}

const INITIAL: BridgeStatus = {
  ready: false,
  webgl: null,
  state: null,
  error: null,
  loaded: false,
};

/**
 * Estado del visor que llega de la página y envío de comandos (protocolo de viewer-bridge).
 * Los comandos que se envían antes de que la página esté lista se guardan y se envían después.
 */
export function useViewerBridge(onEvent?: (event: BridgeEvent) => void) {
  const webview = useRef<WebView<object> | null>(null);
  const pending = useRef<BridgeCommand[]>([]);
  const [status, setStatus] = useState<BridgeStatus>(INITIAL);
  const ready = useRef(false);

  const send = useCallback((command: BridgeCommand) => {
    if (!ready.current || !webview.current) {
      pending.current.push(command);
      return;
    }
    webview.current.injectJavaScript(commandScript(command));
  }, []);

  const onMessage = useCallback(
    (message: WebViewMessageEvent) => {
      const event = decodeEvent(message.nativeEvent.data);
      if (!event) return;
      switch (event.type) {
        case 'ready': {
          ready.current = true;
          setStatus((current) => ({ ...current, ready: true, webgl: event.webgl }));
          const queued = pending.current.splice(0);
          for (const command of queued) webview.current?.injectJavaScript(commandScript(command));
          break;
        }
        case 'state':
          setStatus((current) => ({ ...current, state: event.state }));
          break;
        case 'loaded':
          setStatus((current) => ({ ...current, loaded: true, error: null }));
          break;
        case 'error':
          setStatus((current) => ({
            ...current,
            error: { code: event.code, message: event.message },
          }));
          break;
        case 'pick':
          break;
      }
      onEvent?.(event);
    },
    [onEvent],
  );

  /** La página se va a recargar (el sistema cerró el proceso web): se empieza de cero. */
  const reset = useCallback(() => {
    ready.current = false;
    setStatus(INITIAL);
  }, []);

  return { webview, send, onMessage, status, reset };
}
