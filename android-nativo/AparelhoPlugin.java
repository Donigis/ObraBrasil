package com.obramaster.pro;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** Imprimir (ou salvar em PDF) e guardar o backup: a página sozinha não consegue fazer isso no Android. */
@CapacitorPlugin(name = "Aparelho")
public class AparelhoPlugin extends Plugin {

    @PluginMethod
    public void imprimir(final PluginCall call) {
        final String nome = call.getString("nome", "ObraMaster PRO");
        getActivity().runOnUiThread(() -> {
            try {
                PrintManager impressora = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                final PrintDocumentAdapter pagina = getBridge().getWebView().createPrintDocumentAdapter(nome);
                PrintAttributes folha = new PrintAttributes.Builder()
                    .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                    .build();
                impressora.print(nome, new PrintDocumentAdapter() {
                    @Override
                    public void onStart() {
                        pagina.onStart();
                    }

                    @Override
                    public void onLayout(PrintAttributes antes, PrintAttributes agora, CancellationSignal cancelar, LayoutResultCallback retorno, Bundle extras) {
                        pagina.onLayout(antes, agora, cancelar, retorno, extras);
                    }

                    @Override
                    public void onWrite(PageRange[] paginas, ParcelFileDescriptor destino, CancellationSignal cancelar, WriteResultCallback retorno) {
                        pagina.onWrite(paginas, destino, cancelar, retorno);
                    }

                    @Override
                    public void onFinish() {
                        pagina.onFinish();
                        call.resolve();
                    }
                }, folha);
            } catch (Exception erro) {
                call.reject("Não foi possível abrir a impressão neste aparelho.", erro);
            }
        });
    }

    @PluginMethod
    public void escolherLocal(PluginCall call) {
        Intent pedido = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        pedido.addCategory(Intent.CATEGORY_OPENABLE);
        pedido.setType(call.getString("tipo", "application/json"));
        pedido.putExtra(Intent.EXTRA_TITLE, call.getString("nome", "obramaster-backup.json"));
        try {
            startActivityForResult(call, pedido, "localEscolhido");
        } catch (Exception erro) {
            call.reject("Este aparelho não tem um gerenciador de arquivos.", erro);
        }
    }

    @ActivityCallback
    private void localEscolhido(PluginCall call, ActivityResult resultado) {
        if (call == null) return;
        JSObject resposta = new JSObject();
        Intent dados = resultado.getData();
        if (resultado.getResultCode() == Activity.RESULT_OK && dados != null && dados.getData() != null) {
            resposta.put("uri", dados.getData().toString());
        }
        call.resolve(resposta);
    }

    @PluginMethod
    public void gravar(PluginCall call) {
        try (OutputStream saida = getContext().getContentResolver().openOutputStream(Uri.parse(call.getString("uri")), "wt")) {
            saida.write(call.getString("texto", "").getBytes(StandardCharsets.UTF_8));
            saida.flush();
        } catch (Exception erro) {
            call.reject("Não foi possível gravar o arquivo.", erro);
            return;
        }
        call.resolve();
    }
}
