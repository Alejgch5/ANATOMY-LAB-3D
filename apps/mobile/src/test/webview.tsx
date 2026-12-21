/**
 * WebView simulada: guarda las props de la última que se montó y permite emitir los eventos
 * que enviaría la página del visor (protocolo de viewer-bridge).
 */
import { type BridgeEvent, decodeCommand, encodeEvent } from '@anatomy-lab/viewer-bridge/protocol';
import { forwardRef, useEffect, useImperativeHandle } from 'react';
import { View } from 'react-native';

interface WebViewProps {
  testID?: string;
  onMessage?: (event: { nativeEvent: { data: string } }) => void;
  onContentProcessDidTerminate?: () => void;
  onRenderProcessGone?: () => void;
  source?: { uri: string };
  injectedJavaScriptBeforeContentLoaded?: string;
}

export const webviewState: {
  props: WebViewProps | null;
  injected: string[];
  reloads: number;
  /** Veces que se ha montado una WebView (una nueva tras cada cierre del proceso web). */
  mounts: number;
} = { props: null, injected: [], reloads: 0, mounts: 0 };

export function resetWebView(): void {
  webviewState.props = null;
  webviewState.injected = [];
  webviewState.reloads = 0;
  webviewState.mounts = 0;
}

/** Comandos que la app ha enviado a la página, ya decodificados. */
export function sentCommands() {
  return webviewState.injected
    .map((script) => /receive\((".*")\);true;$/.exec(script)?.[1])
    .filter((raw): raw is string => Boolean(raw))
    .map((raw) => decodeCommand(JSON.parse(raw) as string));
}

export function emit(event: BridgeEvent): void {
  webviewState.props?.onMessage?.({ nativeEvent: { data: encodeEvent(event) } });
}

export const MockWebView = forwardRef<unknown, WebViewProps>(function MockWebView(props, ref) {
  webviewState.props = props;
  useEffect(() => {
    webviewState.mounts += 1;
  }, []);
  useImperativeHandle(ref, () => ({
    injectJavaScript: (script: string) => webviewState.injected.push(script),
    reload: () => {
      webviewState.reloads += 1;
    },
  }));
  return <View testID={props.testID} />;
});
