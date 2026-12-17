package ar.limpio.app;

import java.util.Collections;
import java.util.Set;

public class InstagramActivity extends WebActivity {
    @Override protected String urlInicio() { return "https://www.instagram.com/"; }
    @Override protected String archivoScript() { return "instagram-limpio.user.js"; }
    @Override protected String[] dominiosPropios() { return new String[]{"instagram.com", "facebook.com"}; }
    @Override protected Set<String> origenes() { return new java.util.HashSet<>(java.util.Arrays.asList("https://www.instagram.com", "https://instagram.com")); }
}
