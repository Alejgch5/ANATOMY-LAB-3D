import { configScript } from '@anatomy-lab/viewer-bridge/protocol';
import type { ComponentType, Ref, RefObject } from 'react';
import { StyleSheet } from 'react-native';
import {
  WebView,
  type WebViewMessageEvent,
  type WebViewNavigation,
  type WebViewProps,
} from 'react-native-webview';

import type { Locale } from '../../i18n';
import type { ModelQuality } from '../../stores/preferences';
import { usePalette } from '../../theme';
import type { ViewerPage } from './viewerPage';

export interface ViewerHostProps {
  page: ViewerPage;
  webview: RefObject<WebView<object> | null>;
  quality: ModelQuality;
  locale: Locale;
  onMessage: (event: WebViewMessageEvent) => void;
  /** El sistema cerró el proceso de la página (falta de memoria): hay que recargarla. */
  onCrash: () => void;
}

/**
 * Los tipos de react-native-webview 14 declaran ``class WebView<P = undefined>`` con props
 * ``WebViewProps & P``: con ``P = undefined`` la intersección es ``never``. Se usa el componente
 * con sus props reales.
 */
const BridgeWebView = WebView as unknown as ComponentType<
  WebViewProps & { ref?: Ref<WebView<object> | null> }
>;

/**
 * WebView con la página del visor (ADR 0041). Solo carga esa página local: lee los archivos de
 * la carpeta de la app y no navega a ninguna otra dirección.
 */
export function ViewerHost({
  page,
  webview,
  quality,
  locale,
  onMessage,
  onCrash,
}: ViewerHostProps) {
  const palette = usePalette();
  return (
    <BridgeWebView
      ref={webview}
      testID="viewer-webview"
      source={{ uri: page.uri }}
      originWhitelist={['file://*']}
      onShouldStartLoadWithRequest={(request: WebViewNavigation) =>
        request.url.split('?')[0] === page.uri
      }
      injectedJavaScriptBeforeContentLoaded={configScript({ quality, locale })}
      allowFileAccess
      allowFileAccessFromFileURLs
      allowingReadAccessToURL={page.readAccess}
      javaScriptEnabled
      domStorageEnabled={false}
      cacheEnabled={false}
      setSupportMultipleWindows={false}
      scrollEnabled={false}
      bounces={false}
      overScrollMode="never"
      allowsLinkPreview={false}
      textInteractionEnabled={false}
      webviewDebuggingEnabled={__DEV__}
      onMessage={onMessage}
      onContentProcessDidTerminate={onCrash}
      onRenderProcessGone={onCrash}
      style={[styles.webview, { backgroundColor: palette.viewer }]}
      containerStyle={{ backgroundColor: palette.viewer }}
    />
  );
}

const styles = StyleSheet.create({ webview: { flex: 1 } });
