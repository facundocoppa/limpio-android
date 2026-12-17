package ar.limpio.app;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

public class XActivity extends WebActivity {
    @Override protected String urlInicio() { return "https://x.com/home"; }
    @Override protected String archivoScript() { return "x-limpio.user.js"; }
    @Override protected String[] dominiosPropios() { return new String[]{"x.com", "twitter.com"}; }
    @Override protected Set<String> origenes() {
        return new HashSet<>(Arrays.asList("https://x.com", "https://twitter.com",
                "https://mobile.x.com", "https://mobile.twitter.com"));
    }
    @Override protected boolean usaPuente() { return true; }
}
