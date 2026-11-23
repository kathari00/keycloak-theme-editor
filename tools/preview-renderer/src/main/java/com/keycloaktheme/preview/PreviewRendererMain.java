package com.keycloaktheme.preview;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public final class PreviewRendererMain {
  private final Arguments arguments;
  private final ObjectMapper objectMapper;
  private final ContextBuilder contextBuilder;
  private final VariantLoader variantLoader;
  private final PageRenderer pageRenderer;

  private PreviewRendererMain(Arguments arguments) {
    this.arguments = arguments;
    this.objectMapper = new ObjectMapper().enable(SerializationFeature.INDENT_OUTPUT);
    this.contextBuilder = new ContextBuilder(objectMapper);
    this.variantLoader = new VariantLoader(arguments.overrideRoot);
    this.pageRenderer = new PageRenderer(contextBuilder);
  }

  public static void main(String[] args) throws Exception {
    Arguments arguments = Arguments.from(args);
    PreviewRendererMain renderer = new PreviewRendererMain(arguments);
    renderer.render();
  }

  private void render() throws Exception {
    if (!Files.exists(arguments.inputRoot)) {
      throw new IllegalStateException("Input root not found: " + arguments.inputRoot);
    }

    ContextBuilder.ContextOverrides contextOverrides = contextBuilder.readContextOverrides(arguments.contextMocksPath);
    List<VariantSpec> variants = getVariants();

    // One JVM start renders every requested language: booting the renderer costs
    // far more than the extra render passes.
    for (ContextBuilder.LocaleSpec locale : contextOverrides.getLocales()) {
      Map<String, Object> pagesOutput = new LinkedHashMap<String, Object>();

      for (VariantSpec variant : variants) {
        VariantLoader.VariantInputs inputs = variantLoader.loadVariantInputs(
            variant.baseThemeDir,
            arguments.inputRoot.resolve("base"),
            variant.overlayDir,
            variant.userOverlayDir,
            locale.getSuffix()
        );
        if (inputs == null) {
          continue;
        }

        VariantRenderResult result = renderVariantPages(variant, inputs, contextOverrides, locale);
        logSkippedTemplates(variant.id, result.skippedTemplates);

        if (!result.variantPages.isEmpty()) {
          pagesOutput.put(variant.id, result.variantPages);
        }
      }

      writeOutputs(pagesOutput, locale.getTag());
    }

    System.out.println("Generated preview artifacts in " + arguments.outputRoot);
  }

  private List<VariantSpec> getVariants() throws IOException {
    Map<String, Path> availableThemeDirs = discoverAvailableThemeDirs();

    List<VariantSpec> variants = new ArrayList<VariantSpec>();
    variants.add(new VariantSpec("base", resolveBaseThemeDir("base", availableThemeDirs), null, null));
    // Keycloak 26 ships keycloak.v2, its main branch keycloak.v3: render the ones the input has.
    for (String themeId : Arrays.asList("v2", "v3")) {
      if (availableThemeDirs.containsKey(themeId)) {
        variants.add(new VariantSpec(themeId, availableThemeDirs.get(themeId), null, null));
      }
    }
    Path customPreset = arguments.presetRoot == null ? null : arguments.presetRoot.resolve("custom").resolve("login");
    if (customPreset != null && Files.isDirectory(customPreset)) {
      variants.add(new VariantSpec("custom", resolveBaseThemeDir("base", availableThemeDirs), customPreset, null));
    }

    for (Path userThemeDir : arguments.userThemeDirs) {
      Path userLogin = userThemeDir.resolve("login");
      Path userThemeProps = userLogin.resolve("theme.properties");
      String parentTheme = "base";
      String presetId = null;
      if (Files.exists(userThemeProps)) {
        String content = new String(Files.readAllBytes(userThemeProps), StandardCharsets.UTF_8);
        for (String line : content.split("\\R")) {
          String trimmed = line.trim();
          if (trimmed.startsWith("preset=")) {
            presetId = trimmed.substring(7).trim();
          } else if (trimmed.startsWith("parent=")) {
            parentTheme = trimmed.substring(7).trim();
          }
        }
      }

      Path baseThemeDir = resolveBaseThemeDir(parentTheme, availableThemeDirs);
      String variantId = getVariantId(arguments.userThemeRoot, userThemeDir);
      if (presetId != null && !presetId.isEmpty()) {
        Path presetLogin = arguments.presetRoot.resolve(presetId).resolve("login");
        if (Files.exists(presetLogin)) {
          if (presetId.contains("v2")) {
            baseThemeDir = resolveBaseThemeDir("v2", availableThemeDirs);
          }
          variants.add(new VariantSpec(variantId, baseThemeDir, presetLogin, userLogin));
        } else {
          System.err.println("Warning: preset '" + presetId + "' not found, ignoring preset= directive.");
          variants.add(new VariantSpec(variantId, baseThemeDir, userLogin, null));
        }
      } else {
        variants.add(new VariantSpec(variantId, baseThemeDir, userLogin, null));
      }
    }

    return variants;
  }

  private Map<String, Path> discoverAvailableThemeDirs() throws IOException {
    Map<String, Path> result = new LinkedHashMap<String, Path>();
    addThemeDirsFromRoot(arguments.inputRoot, result);
    addThemeDirsFromRoot(arguments.overrideRoot, result);
    for (Path userThemeDir : arguments.userThemeDirs) {
      addThemeDir(userThemeDir, result);
    }
    return result;
  }

  private void addThemeDirsFromRoot(Path root, Map<String, Path> target) throws IOException {
    if (root == null || !Files.isDirectory(root)) {
      return;
    }
    try (java.nio.file.DirectoryStream<Path> entries = Files.newDirectoryStream(root)) {
      for (Path entry : entries) {
        addThemeDir(entry, target);
      }
    }
  }

  private void addThemeDir(Path themeDir, Map<String, Path> target) {
    if (!isThemeDir(themeDir)) {
      return;
    }
    String themeId = themeDir.getFileName().toString();
    target.putIfAbsent(themeId, themeDir);
  }

  private boolean isThemeDir(Path themeDir) {
    return themeDir != null
        && Files.isDirectory(themeDir)
        && Files.exists(themeDir.resolve("login").resolve("theme.properties"));
  }

  private String getVariantId(Path themesRoot, Path themeDir) {
    Path normalizedRoot = themesRoot == null ? null : themesRoot.toAbsolutePath().normalize();
    Path normalizedThemeDir = themeDir.toAbsolutePath().normalize();
    if (normalizedRoot == null) {
      return normalizedThemeDir.getFileName().toString();
    }

    Path relative = normalizedRoot.relativize(normalizedThemeDir);
    String relativePath = relative.toString().replace('\\', '/');
    if (relativePath.isEmpty()) {
      return normalizedThemeDir.getFileName().toString();
    }
    return relativePath;
  }

  private Path resolveBaseThemeDir(String parent, Map<String, Path> availableThemeDirs) {
    String normalizedParent = normalizeParentThemeId(parent);
    Path resolved = availableThemeDirs.get(normalizedParent);
    if (resolved == null && normalizedParent.contains("v2")) {
      resolved = availableThemeDirs.get("v2");
    }
    boolean usedBaseFallback = false;
    if (resolved == null) {
      resolved = availableThemeDirs.get("base");
      usedBaseFallback = true;
    }
    if (resolved != null) {
      if (usedBaseFallback && parent != null && !parent.trim().isEmpty()) {
        System.err.println("Warning: parent '" + parent.trim() + "' not found, falling back to 'base'.");
      }
      return resolved;
    }
    throw new IllegalStateException("Unable to resolve base theme directory.");
  }

  private String normalizeParentThemeId(String parent) {
    String normalized = parent == null ? "" : parent.trim();
    if (normalized.isEmpty()) {
      return "base";
    }
    if (!normalized.startsWith("keycloak.")) {
      return normalized;
    }
    String suffix = normalized.substring("keycloak.".length()).trim();
    return suffix.isEmpty() ? "base" : suffix;
  }

  private VariantRenderResult renderVariantPages(
      VariantSpec variant,
      VariantLoader.VariantInputs inputs,
      ContextBuilder.ContextOverrides contextOverrides,
      ContextBuilder.LocaleSpec locale
  ) {
    Map<String, Map<String, String>> variantPages = new LinkedHashMap<String, Map<String, String>>();
    List<String> skippedTemplates = new ArrayList<String>();

    for (String pageTemplate : inputs.getPageTemplates()) {
      String pageId = pageTemplate.replace(".ftl", ".html");

      Map<String, String> pageStates = renderPageWithStates(
          variant, inputs, contextOverrides, locale, pageTemplate, pageId, skippedTemplates
      );

      if (pageStates != null && !pageStates.isEmpty()) {
        variantPages.put(pageId, pageStates);
      }
    }

    return new VariantRenderResult(variantPages, skippedTemplates);
  }

  private Map<String, String> renderPageWithStates(
      VariantSpec variant,
      VariantLoader.VariantInputs inputs,
      ContextBuilder.ContextOverrides contextOverrides,
      ContextBuilder.LocaleSpec locale,
      String pageTemplate,
      String pageId,
      List<String> skippedTemplates
  ) {
    Map<String, Object> localeContext = locale.getContext();
    Map<String, Object> defaultContext = contextBuilder.buildPageContextOverride(
        contextOverrides, pageTemplate, localeContext
    );
    // If no page-specific mock exists, fall back to the login page context.
    // Most custom pages extend the login template and need url, realm, etc.
    // Tested against the mock rather than the merged result, which the locale
    // context alone would already make non-empty.
    Map<String, Object> pageMock = contextOverrides.getPages().get(pageTemplate);
    if ((pageMock == null || pageMock.isEmpty()) && !pageTemplate.equals("login.ftl")) {
      defaultContext = contextBuilder.buildPageContextOverride(contextOverrides, "login.ftl", localeContext);
    }

    String defaultHtml;
    try {
      defaultHtml = pageRenderer.renderPage(
          pageTemplate, pageId, variant.id, variant.overlayDir, variant.userOverlayDir, inputs, defaultContext
      );
    } catch (Exception error) {
      skippedTemplates.add(pageTemplate + ": " + summarizeError(error));
      return null;
    }

    if (defaultHtml.trim().isEmpty()) {
      skippedTemplates.add(pageTemplate + ": renders empty output (macro-only template)");
      return null;
    }

    Map<String, String> states = new LinkedHashMap<String, String>();
    states.put("default", defaultHtml);

    String stateKeyPrefix = pageTemplate + "@";
    for (String pageKey : contextOverrides.getPages().keySet()) {
      if (!pageKey.startsWith(stateKeyPrefix)) {
        continue;
      }
      String stateId = pageKey.substring(stateKeyPrefix.length());
      try {
        Map<String, Object> stateContext = contextBuilder.buildPageContextOverride(
            contextOverrides, pageKey, localeContext
        );
        String stateHtml = pageRenderer.renderPage(
            pageTemplate, pageId, variant.id, variant.overlayDir, variant.userOverlayDir, inputs, stateContext
        );
        if (!stateHtml.trim().isEmpty()) {
          states.put(stateId, stateHtml);
        }
      } catch (Exception stateError) {
        skippedTemplates.add(pageTemplate + "/" + stateId + ": " + summarizeError(stateError));
      }
    }

    return states;
  }

  private void logSkippedTemplates(String variantId, List<String> skippedTemplates) {
    if (skippedTemplates.isEmpty()) {
      return;
    }

    System.err.println("Skipped " + skippedTemplates.size() + " template(s) for variant " + variantId + " due to unsupported preview context.");
    int sampleCount = Math.min(3, skippedTemplates.size());
    for (int i = 0; i < sampleCount; i++) {
      System.err.println("  - " + skippedTemplates.get(i));
    }
    if (skippedTemplates.size() > sampleCount) {
      System.err.println("  - ... and " + (skippedTemplates.size() - sampleCount) + " more");
    }
  }

  private String summarizeError(Exception error) {
    String message = error.getMessage();
    if (message == null || message.trim().isEmpty()) {
      return error.getClass().getSimpleName();
    }

    // FreeMarker puts the missing expression on the second line.
    String[] lines = message.split("\\R", 3);
    String summary = lines[0].trim();
    if (lines.length > 1 && !lines[1].trim().isEmpty()) {
      summary += " " + lines[1].trim();
    }
    return summary;
  }

  /** The base language keeps the original `pages.json` name; others get a suffixed sibling. */
  private void writeOutputs(Map<String, Object> pagesOutput, String localeTag) throws IOException {
    Files.createDirectories(arguments.outputRoot);
    String fileName = VariantLoader.BASE_LOCALE_SUFFIX.equals(localeTag)
        ? "pages.json"
        : "pages." + localeTag + ".json";
    writeJson(arguments.outputRoot.resolve(fileName), buildPagesOutputEnvelope(pagesOutput));
  }

  private Map<String, Object> buildPagesOutputEnvelope(Map<String, Object> pageVariants) {
    Map<String, Object> output = new LinkedHashMap<String, Object>();
    output.put("generatedAt", Instant.now().toString());
    output.put("keycloakTag", arguments.keycloakTag);
    output.put("variants", pageVariants);
    return output;
  }

  private void writeJson(Path outputPath, Map<String, Object> value) throws IOException {
    Files.createDirectories(outputPath.getParent());
    String json = objectMapper.writeValueAsString(value) + "\n";
    Files.write(outputPath, json.getBytes(StandardCharsets.UTF_8));
  }

  private static final class VariantSpec {
    private final String id;
    private final Path baseThemeDir;
    private final Path overlayDir;
    private final Path userOverlayDir;

    private VariantSpec(String id, Path baseThemeDir, Path overlayDir, Path userOverlayDir) {
      this.id = id;
      this.baseThemeDir = baseThemeDir;
      this.overlayDir = overlayDir;
      this.userOverlayDir = userOverlayDir;
    }
  }

  private static final class VariantRenderResult {
    private final Map<String, Map<String, String>> variantPages;
    private final List<String> skippedTemplates;

    private VariantRenderResult(
        Map<String, Map<String, String>> variantPages,
        List<String> skippedTemplates
    ) {
      this.variantPages = variantPages;
      this.skippedTemplates = skippedTemplates;
    }
  }

  private static final class Arguments {
    private final Path inputRoot;
    private final Path overrideRoot;
    private final Path presetRoot;
    private final Path outputRoot;
    private final Path contextMocksPath;
    private final Path userThemeRoot;
    private final List<Path> userThemeDirs;
    private final String keycloakTag;

    private Arguments(
        Path inputRoot,
        Path overrideRoot,
        Path presetRoot,
        Path outputRoot,
        Path contextMocksPath,
        Path userThemeRoot,
        List<Path> userThemeDirs,
        String keycloakTag
    ) {
      this.inputRoot = inputRoot;
      this.overrideRoot = overrideRoot;
      this.presetRoot = presetRoot;
      this.outputRoot = outputRoot;
      this.contextMocksPath = contextMocksPath;
      this.userThemeRoot = userThemeRoot;
      this.userThemeDirs = userThemeDirs;
      this.keycloakTag = keycloakTag;
    }

    private static final int MAX_DISCOVERY_DEPTH = 5;

    private static List<Path> discoverThemeDirs(Path dir) {
      return discoverThemeDirs(dir, MAX_DISCOVERY_DEPTH, true);
    }

    private static List<Path> discoverThemeDirs(Path dir, int depth, boolean includeCurrent) {
      List<Path> result = new ArrayList<Path>();
      if (dir == null || depth <= 0 || !Files.isDirectory(dir)) {
        return result;
      }
      if (includeCurrent && Files.exists(dir.resolve("login").resolve("theme.properties"))) {
        result.add(dir);
      }
      try {
        for (Path child : Files.newDirectoryStream(dir)) {
          if (Files.isDirectory(child)) {
            String name = child.getFileName().toString();
            if (name.startsWith(".") || name.equals("node_modules") || name.equals("dist") || name.equals("build") || name.equals("target")) {
              continue;
            }
            result.addAll(discoverThemeDirs(child, depth - 1, true));
          }
        }
      } catch (IOException ignored) {
      }
      return result;
    }

    private static Arguments from(String[] args) {
      Map<String, String> values = new HashMap<String, String>();
      for (int i = 0; i < args.length; i++) {
        String key = args[i];
        if (!key.startsWith("--")) {
          continue;
        }

        int separatorIndex = key.indexOf('=');
        if (separatorIndex > 2) {
          values.put(key.substring(2, separatorIndex), key.substring(separatorIndex + 1));
          continue;
        }

        String value = i + 1 < args.length ? args[i + 1] : "";
        if (!value.startsWith("--")) {
          values.put(key.substring(2), value);
          i++;
        }
      }

      Path inputRoot = Paths.get(values.getOrDefault("input", "public/keycloak-upstream"));
      Path overrideRoot = Paths.get(values.getOrDefault("overrides", "public/keycloak-dev-resources/themes"));
      Path presetRoot = Paths.get(values.getOrDefault("presets", "public/keycloak-dev-resources/themes"));
      Path outputRoot = Paths.get(values.getOrDefault("output", "src/features/preview/generated"));

      String contextMocks = values.get("context-mocks");
      if (contextMocks == null || contextMocks.trim().isEmpty()) {
        throw new IllegalArgumentException("Missing required argument: --context-mocks=<path-to-json>");
      }
      Path contextMocksPath = Paths.get(contextMocks.trim());

      Path userThemeRoot = null;
      List<Path> userThemeDirs = new ArrayList<Path>();
      String userThemeValue = values.get("user-theme");
      if (userThemeValue != null && !userThemeValue.trim().isEmpty()) {
        userThemeRoot = Paths.get(userThemeValue.trim()).toAbsolutePath().normalize();
        userThemeDirs = discoverThemeDirs(userThemeRoot);
      }

      String keycloakTag = values.getOrDefault("tag", "26.x");

      return new Arguments(
          inputRoot,
          overrideRoot,
          presetRoot,
          outputRoot,
          contextMocksPath,
          userThemeRoot,
          userThemeDirs,
          keycloakTag
      );
    }
  }
}
