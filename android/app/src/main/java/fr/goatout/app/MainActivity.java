package fr.goatout.app;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.core.content.FileProvider;
import androidx.documentfile.provider.DocumentFile;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * GOATout : l'appli web (dossier assets/www) dans une WebView, avec ce que le navigateur ne sait pas faire :
 * stockage qui reste, dossiers du téléphone gardés d'un lancement à l'autre (sauvegarde automatique,
 * dossier Gadgetbridge), enregistrement dans Téléchargements, partage, réception de fichiers partagés.
 * Le côté web est dans js/apk.js.
 */
public class MainActivity extends Activity {
    private static final String HOTE = "appassets.androidplatform.net";
    private static final String ACCUEIL = "https://" + HOTE + "/assets/www/index.html";
    private static final int REQ_FICHIER = 1;
    private static final int REQ_DOSSIER = 2;
    private static final int REQ_POSITION = 3;
    // Mise à jour : l'APK et son numéro de version publiés par GitHub Actions (release « apk-derniere »)
    private static final String DEPOT_MAJ = "https://github.com/cyrilboisset-glitch/New-strava/releases/download/apk-derniere/";

    private WebView webView;
    private SharedPreferences prefs;
    private final ExecutorService fond = Executors.newSingleThreadExecutor();

    private ValueCallback<Uri[]> choixFichier;
    private String dossierDemande; // identifiant (role) du dossier en cours de choix
    private String dossierDemandeId; // identifiant de la réponse attendue par la page
    private GeolocationPermissions.Callback positionEnAttente;
    private String positionOrigine;

    private final Map<String, Uri> jetonsDossier = new ConcurrentHashMap<>();
    private final Map<String, File> jetonsRecus = new ConcurrentHashMap<>();
    private final Map<String, Flux> flux = new ConcurrentHashMap<>();
    private final List<JSONObject> recusEnAttente = new ArrayList<>();

    /** Un fichier en cours d'écriture, morceau par morceau, depuis la page. */
    private static class Flux {
        OutputStream sortie;
        Runnable fin; // appelé à la fermeture (renommer, finaliser…)
        String resultat = "ok";
        String nom;
        String mime;
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        prefs = getSharedPreferences("goatout", MODE_PRIVATE);
        webView = new WebView(this);
        setContentView(webView);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setGeolocationEnabled(true);
        s.setBuiltInZoomControls(false);
        s.setUserAgentString(s.getUserAgentString() + " GOATout-APK/1");

        webView.addJavascriptInterface(new Pont(), "GoatoutNatif");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!HOTE.equals(u.getHost())) return null;
                try {
                    String chemin = u.getPath();
                    if (chemin == null) return null;
                    if (chemin.startsWith("/assets/")) return servirAsset(chemin.substring("/assets/".length()));
                    if (chemin.startsWith("/saf/")) return servirDocument(chemin.substring("/saf/".length()));
                    if (chemin.startsWith("/partage/")) return servirRecu(chemin.substring("/partage/".length()));
                } catch (Exception e) {
                    return reponse(404, "text/plain", null);
                }
                return reponse(404, "text/plain", null);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOTE.equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignore) { }
                return true;
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (choixFichier != null) choixFichier.onReceiveValue(null);
                choixFichier = cb;
                try {
                    startActivityForResult(p.createIntent(), REQ_FICHIER);
                } catch (Exception e) {
                    choixFichier = null;
                    return false;
                }
                return true;
            }

            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) {
                if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                    cb.invoke(origin, true, false);
                } else {
                    positionEnAttente = cb;
                    positionOrigine = origin;
                    requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_POSITION);
                }
            }
        });

        recevoir(getIntent());
        if (b == null) webView.loadUrl(ACCUEIL); else webView.restoreState(b);
    }

    @Override
    protected void onSaveInstanceState(Bundle b) {
        super.onSaveInstanceState(b);
        webView.saveState(b);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        recevoir(intent);
    }

    @Override
    protected void onPause() { super.onPause(); webView.onPause(); }

    @Override
    protected void onResume() { super.onResume(); webView.onResume(); }

    @Override
    protected void onDestroy() {
        fond.shutdown();
        super.onDestroy();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (webView.canGoBack()) webView.goBack();
        else moveTaskToBack(true);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        if (code == REQ_POSITION && positionEnAttente != null) {
            boolean ok = res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED;
            positionEnAttente.invoke(positionOrigine, ok, false);
            positionEnAttente = null;
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    protected void onActivityResult(int code, int resultat, Intent data) {
        super.onActivityResult(code, resultat, data);
        if (code == REQ_FICHIER && choixFichier != null) {
            choixFichier.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultat, data));
            choixFichier = null;
        } else if (code == REQ_DOSSIER) {
            String idReponse = dossierDemandeId;
            String role = dossierDemande;
            dossierDemandeId = null;
            if (resultat == RESULT_OK && data != null && data.getData() != null) {
                Uri uri = data.getData();
                try {
                    getContentResolver().takePersistableUriPermission(uri,
                            Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                } catch (Exception ignore) { }
                prefs.edit().putString("dossier:" + role, uri.toString()).apply();
                DocumentFile d = DocumentFile.fromTreeUri(this, uri);
                JSONObject o = new JSONObject();
                try {
                    o.put("uri", uri.toString());
                    o.put("nom", d != null && d.getName() != null ? d.getName() : "dossier");
                } catch (Exception ignore) { }
                repondre(idReponse, o.toString());
            } else {
                repondre(idReponse, "null");
            }
        }
    }

    // ---- Réponses vers la page -------------------------------------------------------

    private void repondre(String id, String json) {
        if (id == null) return;
        final String js = "window.__natifRepondre && window.__natifRepondre(" + JSONObject.quote(id) + "," + JSONObject.quote(json) + ")";
        runOnUiThread(() -> webView.evaluateJavascript(js, null));
    }

    private void avertirPage(String fonction) {
        final String js = "window." + fonction + " && window." + fonction + "()";
        runOnUiThread(() -> webView.evaluateJavascript(js, null));
    }

    private void dire(String texte) {
        runOnUiThread(() -> Toast.makeText(this, texte, Toast.LENGTH_LONG).show());
    }

    // ---- Services de fichiers pour la page ---------------------------------------------

    private static final Map<String, String> TYPES = new HashMap<>();
    static {
        TYPES.put("html", "text/html");
        TYPES.put("js", "text/javascript");
        TYPES.put("mjs", "text/javascript");
        TYPES.put("css", "text/css");
        TYPES.put("json", "application/json");
        TYPES.put("webmanifest", "application/manifest+json");
        TYPES.put("woff2", "font/woff2");
        TYPES.put("png", "image/png");
        TYPES.put("svg", "image/svg+xml");
        TYPES.put("jpg", "image/jpeg");
    }

    private static WebResourceResponse reponse(int code, String type, InputStream flux) {
        Map<String, String> en = new HashMap<>();
        en.put("Access-Control-Allow-Origin", "*");
        en.put("Cache-Control", "no-cache");
        return new WebResourceResponse(type, null, code, code == 200 ? "OK" : "Not found", en,
                flux != null ? flux : new java.io.ByteArrayInputStream(new byte[0]));
    }

    private WebResourceResponse servirAsset(String chemin) throws IOException {
        String ext = chemin.contains(".") ? chemin.substring(chemin.lastIndexOf('.') + 1).toLowerCase() : "";
        String type = TYPES.containsKey(ext) ? TYPES.get(ext) : "application/octet-stream";
        return reponse(200, type, getAssets().open(chemin));
    }

    private WebResourceResponse servirDocument(String jeton) throws IOException {
        Uri u = jetonsDossier.get(jeton);
        if (u == null) return reponse(404, "text/plain", null);
        String type = getContentResolver().getType(u);
        return reponse(200, type != null ? type : "application/octet-stream", getContentResolver().openInputStream(u));
    }

    private WebResourceResponse servirRecu(String jeton) throws IOException {
        File f = jetonsRecus.get(jeton);
        if (f == null || !f.exists()) return reponse(404, "text/plain", null);
        return reponse(200, "application/octet-stream", new FileInputStream(f));
    }

    // ---- Fichiers reçus (menu Partager d'Android, « Ouvrir avec ») ----------------------------

    private void recevoir(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        final List<Uri> uris = new ArrayList<>();
        if (Intent.ACTION_SEND.equals(action)) {
            Uri u = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null) uris.add(u);
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            ArrayList<Uri> l = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (l != null) uris.addAll(l);
        } else if (Intent.ACTION_VIEW.equals(action) && intent.getData() != null) {
            uris.add(intent.getData());
        }
        if (uris.isEmpty()) return;
        fond.execute(() -> {
            File dossier = new File(getCacheDir(), "recus");
            //noinspection ResultOfMethodCallIgnored
            dossier.mkdirs();
            for (Uri u : uris) {
                try {
                    String nom = nomDe(u);
                    String jeton = UUID.randomUUID().toString();
                    File f = new File(dossier, jeton);
                    try (InputStream in = getContentResolver().openInputStream(u); OutputStream out = new FileOutputStream(f)) {
                        if (in == null) continue;
                        byte[] buf = new byte[65536];
                        int n;
                        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                    }
                    jetonsRecus.put(jeton, f);
                    JSONObject o = new JSONObject();
                    o.put("nom", nom);
                    o.put("jeton", jeton);
                    synchronized (recusEnAttente) { recusEnAttente.add(o); }
                } catch (Exception e) {
                    dire("Fichier reçu illisible : " + e.getMessage());
                }
            }
            avertirPage("__natifPartageNouveau");
        });
    }

    private String nomDe(Uri u) {
        String nom = null;
        if ("content".equals(u.getScheme())) {
            try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                if (c != null && c.moveToFirst()) nom = c.getString(0);
            } catch (Exception ignore) { }
        }
        if (nom == null) nom = u.getLastPathSegment();
        return nom != null ? nom : "fichier";
    }

    // ---- Le pont appelé par la page (js/apk.js) ------------------------------------------

    private class Pont {
        /** Choisit un dossier du téléphone ; la page reçoit la réponse par __natifRepondre(id, json). */
        @JavascriptInterface
        public void choisirDossier(String idReponse, String role) {
            runOnUiThread(() -> {
                dossierDemandeId = idReponse;
                dossierDemande = role;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                        | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
                try {
                    startActivityForResult(i, REQ_DOSSIER);
                } catch (Exception e) {
                    repondre(idReponse, "null");
                }
            });
        }

        /** Dernier dossier choisi pour ce rôle (gardé ici, hors des données de la page) : {uri, nom} ou "". */
        @JavascriptInterface
        public String dossierMemorise(String role) {
            String uri = prefs.getString("dossier:" + role, null);
            if (uri == null) return "";
            Uri u = Uri.parse(uri);
            if (!autorise(u)) return "";
            DocumentFile d = DocumentFile.fromTreeUri(MainActivity.this, u);
            try {
                JSONObject o = new JSONObject();
                o.put("uri", uri);
                o.put("nom", d != null && d.getName() != null ? d.getName() : "dossier");
                return o.toString();
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public boolean permissionDossier(String uri) {
            return autorise(Uri.parse(uri));
        }

        private boolean autorise(Uri u) {
            for (android.content.UriPermission p : getContentResolver().getPersistedUriPermissions()) {
                if (p.getUri().equals(u) && p.isReadPermission() && p.isWritePermission()) return true;
            }
            return false;
        }

        @JavascriptInterface
        public String lister(String uri) {
            JSONArray tout = new JSONArray();
            try {
                DocumentFile d = DocumentFile.fromTreeUri(MainActivity.this, Uri.parse(uri));
                if (d == null) return "[]";
                for (DocumentFile f : d.listFiles()) {
                    String nom = f.getName();
                    if (nom == null || nom.endsWith(".part")) continue;
                    JSONObject o = new JSONObject();
                    o.put("nom", nom);
                    o.put("dossier", f.isDirectory());
                    o.put("taille", f.length());
                    o.put("modif", f.lastModified());
                    tout.put(o);
                }
            } catch (Exception ignore) { }
            return tout.toString();
        }

        /** Adresse (dans la page) pour lire un fichier du dossier ; "" s'il n'existe pas. */
        @JavascriptInterface
        public String urlFichier(String uri, String nom) {
            DocumentFile d = DocumentFile.fromTreeUri(MainActivity.this, Uri.parse(uri));
            DocumentFile f = d != null ? d.findFile(nom) : null;
            if (f == null || !f.isFile()) return "";
            String jeton = UUID.randomUUID().toString();
            jetonsDossier.put(jeton, f.getUri());
            return "https://" + HOTE + "/saf/" + jeton;
        }

        @JavascriptInterface
        public boolean supprimer(String uri, String nom) {
            DocumentFile d = DocumentFile.fromTreeUri(MainActivity.this, Uri.parse(uri));
            DocumentFile f = d != null ? d.findFile(nom) : null;
            return f != null && f.delete();
        }

        /** Écrit dans un fichier temporaire « nom.part », remplacé à la fermeture. Renvoie un identifiant ou "". */
        @JavascriptInterface
        public String ouvrirEcriture(String uri, String nom) {
            try {
                final DocumentFile d = DocumentFile.fromTreeUri(MainActivity.this, Uri.parse(uri));
                if (d == null) return "";
                final String temporaire = nom + ".part";
                DocumentFile ancien = d.findFile(temporaire);
                if (ancien != null) ancien.delete();
                final DocumentFile temp = d.createFile("application/octet-stream", temporaire);
                if (temp == null) return "";
                final Flux fl = new Flux();
                fl.nom = nom;
                fl.sortie = getContentResolver().openOutputStream(temp.getUri(), "w");
                fl.fin = () -> {
                    DocumentFile vieux = d.findFile(nom);
                    if (vieux != null) vieux.delete();
                    if (!temp.renameTo(nom)) fl.resultat = "renommage impossible";
                };
                String id = UUID.randomUUID().toString();
                flux.put(id, fl);
                return id;
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public boolean ecrire(String id, String base64) {
            Flux fl = flux.get(id);
            if (fl == null || fl.sortie == null) return false;
            try {
                fl.sortie.write(Base64.decode(base64, Base64.DEFAULT));
                return true;
            } catch (Exception e) {
                fl.resultat = e.getMessage();
                return false;
            }
        }

        /** "ok" ou le message d'erreur. */
        @JavascriptInterface
        public String fermerEcriture(String id) {
            Flux fl = flux.remove(id);
            if (fl == null) return "flux inconnu";
            try {
                fl.sortie.close();
                if (fl.fin != null) fl.fin.run();
            } catch (Exception e) {
                return String.valueOf(e.getMessage());
            }
            return fl.resultat;
        }

        // ---- Enregistrer dans Téléchargements ----

        @JavascriptInterface
        public String enregistrerDebut(String nom, String mime) {
            try {
                ContentValues v = new ContentValues();
                v.put(MediaStore.Downloads.DISPLAY_NAME, nom);
                v.put(MediaStore.Downloads.MIME_TYPE, mime != null && !mime.isEmpty() ? mime : "application/octet-stream");
                v.put(MediaStore.Downloads.RELATIVE_PATH, "Download/");
                v.put(MediaStore.Downloads.IS_PENDING, 1);
                final Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (u == null) return "";
                final Flux fl = new Flux();
                fl.nom = nom;
                fl.sortie = getContentResolver().openOutputStream(u);
                fl.fin = () -> {
                    ContentValues fini = new ContentValues();
                    fini.put(MediaStore.Downloads.IS_PENDING, 0);
                    getContentResolver().update(u, fini, null, null);
                    dire("Enregistré dans Téléchargements : " + nom);
                };
                String id = UUID.randomUUID().toString();
                flux.put(id, fl);
                return id;
            } catch (Exception e) {
                return "";
            }
        }

        // ---- Partager (menu d'Android) ----

        @JavascriptInterface
        public String partagerDebut(String nom, String mime) {
            try {
                File dossier = new File(getCacheDir(), "partages");
                //noinspection ResultOfMethodCallIgnored
                dossier.mkdirs();
                final Flux fl = new Flux();
                fl.nom = nom.replaceAll("[/\\\\]", "_");
                fl.mime = mime != null && !mime.isEmpty() ? mime : "application/octet-stream";
                fl.sortie = new FileOutputStream(new File(dossier, fl.nom));
                String id = UUID.randomUUID().toString();
                flux.put(id, fl);
                return id;
            } catch (Exception e) {
                return "";
            }
        }

        /** noms : tableau JSON des noms déjà écrits ; types : leurs types. */
        @JavascriptInterface
        public void partager(String nomsJson, String typesJson, String titre, String texte) {
            runOnUiThread(() -> {
                try {
                    JSONArray noms = new JSONArray(nomsJson);
                    JSONArray types = new JSONArray(typesJson);
                    Intent i = new Intent(noms.length() > 1 ? Intent.ACTION_SEND_MULTIPLE : Intent.ACTION_SEND);
                    if (noms.length() == 0) {
                        i.setType("text/plain");
                        if (texte != null && !texte.isEmpty()) i.putExtra(Intent.EXTRA_TEXT, texte);
                    } else {
                        ArrayList<Uri> uris = new ArrayList<>();
                        for (int k = 0; k < noms.length(); k++) {
                            File f = new File(new File(getCacheDir(), "partages"), noms.getString(k));
                            uris.add(FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fileprovider", f));
                        }
                        i.setType(noms.length() == 1 ? types.getString(0) : "*/*");
                        if (uris.size() == 1) i.putExtra(Intent.EXTRA_STREAM, uris.get(0));
                        else i.putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris);
                        ClipData clip = ClipData.newRawUri("", uris.get(0));
                        for (int k = 1; k < uris.size(); k++) clip.addItem(new ClipData.Item(uris.get(k)));
                        i.setClipData(clip);
                        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        if (texte != null && !texte.isEmpty()) i.putExtra(Intent.EXTRA_TEXT, texte);
                    }
                    if (titre != null && !titre.isEmpty()) i.putExtra(Intent.EXTRA_SUBJECT, titre);
                    startActivity(Intent.createChooser(i, titre != null && !titre.isEmpty() ? titre : "Partager"));
                } catch (Exception e) {
                    dire("Partage impossible : " + e.getMessage());
                }
            });
        }

        // ---- Fichiers reçus ----

        /** [{nom, jeton}] reçus depuis le dernier appel ; la page les lit sur /partage/<jeton>. */
        @JavascriptInterface
        public String partagesRecus() {
            JSONArray a = new JSONArray();
            synchronized (recusEnAttente) {
                for (JSONObject o : recusEnAttente) a.put(o);
                recusEnAttente.clear();
            }
            return a.toString();
        }

        @JavascriptInterface
        public void partageLu(String jeton) {
            File f = jetonsRecus.remove(jeton);
            if (f != null) f.delete();
        }

        // ---- Écriture (commun : enregistrer, partager) : même ecrire / fermer ----
        // (fermerEcriture ferme aussi un flux « partager » : pas de fin à faire)

        // ---- Mise à jour de l'appli ----

        /** {code, nom} de la version installée */
        @JavascriptInterface
        public String versionInstallee() {
            JSONObject o = new JSONObject();
            try {
                PackageInfo p = getPackageManager().getPackageInfo(getPackageName(), 0);
                o.put("code", p.getLongVersionCode());
                o.put("nom", p.versionName);
            } catch (Exception ignore) { }
            return o.toString();
        }

        /** Répond le contenu de version.json publié avec l'APK ({versionCode, versionName, date}) ou {erreur} */
        @JavascriptInterface
        public void verifierMiseAJour(String idReponse) {
            new Thread(() -> {
                try {
                    HttpURLConnection c = connexion(DEPOT_MAJ + "version.json");
                    if (c.getResponseCode() != 200) throw new IOException("réponse " + c.getResponseCode());
                    try (InputStream in = c.getInputStream()) {
                        String txt = new String(lireTout(in), StandardCharsets.UTF_8);
                        new JSONObject(txt); // vérifie que c'est bien du JSON
                        repondre(idReponse, txt);
                    }
                } catch (Exception e) {
                    repondre(idReponse, erreurJson(e));
                }
            }).start();
        }

        /**
         * Télécharge le nouvel APK et ouvre l'installateur d'Android (la mise à jour garde les données :
         * même clé de signature). La première fois, Android demande d'autoriser GOATout à installer des
         * applis : on ouvre ce réglage et on répond {etat: "autorisation"}. Avancement : window.__majProgression(%).
         */
        @JavascriptInterface
        public void installerMiseAJour(String idReponse) {
            if (!getPackageManager().canRequestPackageInstalls()) {
                runOnUiThread(() -> {
                    try {
                        startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
                    } catch (Exception ignore) { }
                });
                repondre(idReponse, "{\"etat\":\"autorisation\"}");
                return;
            }
            new Thread(() -> {
                try {
                    File dossier = new File(getCacheDir(), "maj");
                    //noinspection ResultOfMethodCallIgnored
                    dossier.mkdirs();
                    File apk = new File(dossier, "GOATout.apk");
                    HttpURLConnection c = connexion(DEPOT_MAJ + "GOATout.apk");
                    if (c.getResponseCode() != 200) throw new IOException("réponse " + c.getResponseCode());
                    long total = c.getContentLengthLong();
                    try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(apk)) {
                        byte[] tampon = new byte[64 * 1024];
                        long lu = 0;
                        int n;
                        int dernier = -1;
                        while ((n = in.read(tampon)) > 0) {
                            out.write(tampon, 0, n);
                            lu += n;
                            int pct = total > 0 ? (int) (lu * 100 / total) : -1;
                            if (pct != dernier) { dernier = pct; progression(pct); }
                        }
                    }
                    // contrôle : bien un APK de GOATout, plus récent que celui installé
                    PackageInfo nouveau = getPackageManager().getPackageArchiveInfo(apk.getPath(), 0);
                    PackageInfo actuel = getPackageManager().getPackageInfo(getPackageName(), 0);
                    if (nouveau == null || !getPackageName().equals(nouveau.packageName)) throw new IOException("fichier téléchargé illisible");
                    if (nouveau.getLongVersionCode() <= actuel.getLongVersionCode()) {
                        repondre(idReponse, "{\"etat\":\"a-jour\"}");
                        return;
                    }
                    Uri u = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fileprovider", apk);
                    Intent i = new Intent(Intent.ACTION_VIEW);
                    i.setDataAndType(u, "application/vnd.android.package-archive");
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    runOnUiThread(() -> startActivity(i));
                    repondre(idReponse, "{\"etat\":\"installation\"}");
                } catch (Exception e) {
                    repondre(idReponse, erreurJson(e));
                }
            }).start();
        }
    }

    // ---- Outils de la mise à jour ----

    private static HttpURLConnection connexion(String adresse) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(adresse).openConnection();
        c.setInstanceFollowRedirects(true); // github.com -> serveur des fichiers (https -> https)
        c.setUseCaches(false);
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setRequestProperty("User-Agent", "GOATout-APK");
        return c;
    }

    private static byte[] lireTout(InputStream in) throws IOException {
        java.io.ByteArrayOutputStream b = new java.io.ByteArrayOutputStream();
        byte[] t = new byte[16 * 1024];
        int n;
        while ((n = in.read(t)) > 0) b.write(t, 0, n);
        return b.toByteArray();
    }

    private static String erreurJson(Exception e) {
        JSONObject o = new JSONObject();
        try { o.put("erreur", e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName()); } catch (Exception ignore) { }
        return o.toString();
    }

    private void progression(int pct) {
        final String js = "window.__majProgression && window.__majProgression(" + pct + ")";
        runOnUiThread(() -> webView.evaluateJavascript(js, null));
    }
}
