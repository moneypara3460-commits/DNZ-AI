package com.dnz.gameprototype;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
public class MainActivity extends Activity {
    @Override public void onCreate(Bundle b) {
        super.onCreate(b);
        WebView view=new WebView(this);
        view.getSettings().setJavaScriptEnabled(true);
        view.getSettings().setAllowFileAccess(false);
        view.getSettings().setAllowContentAccess(false);
        view.getSettings().setBlockNetworkLoads(true);
        view.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
        });
        try (java.io.InputStream in=getAssets().open("index.html")) {
            java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream();
            byte[] data=new byte[4096];int n;while((n=in.read(data))!=-1)out.write(data,0,n);
            view.loadDataWithBaseURL(null,new String(out.toByteArray(),java.nio.charset.StandardCharsets.UTF_8),"text/html","UTF-8",null);
        } catch(java.io.IOException e){view.loadData("Game asset unavailable","text/plain","UTF-8");}
        setContentView(view);
    }
}
