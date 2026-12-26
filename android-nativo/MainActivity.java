package com.obramaster.pro;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AparelhoPlugin.class);
        super.onCreate(savedInstanceState);

        // Botão Voltar do celular: volta para a tela anterior do aplicativo; na primeira, só minimiza
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView tela = getBridge().getWebView();
                if (tela.canGoBack()) tela.goBack();
                else moveTaskToBack(true);
            }
        });
    }
}
