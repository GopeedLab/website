import { createShikiFactory } from "fumadocs-core/highlight/shiki";
import { createOpenAPIPageBase } from "fumadocs-openapi/ui/base";

// Load ONLY the minimal languages & themes needed by OpenAPI code samples,
// instead of bundling all 248 TextMate grammars + 65 themes + Oniguruma WASM (~17 MB).
const lightShikiFactory = createShikiFactory({
  async init() {
    const [
      { createHighlighterCore },
      { createJavaScriptRegexEngine },
      githubLight,
      githubDark,
      json,
      bash,
      javascript,
      typescript,
      python,
      go,
      http,
    ] = await Promise.all([
      import("shiki/core"),
      import("shiki/engine/javascript"),
      import("shiki/themes/github-light.mjs"),
      import("shiki/themes/github-dark.mjs"),
      import("shiki/langs/json.mjs"),
      import("shiki/langs/bash.mjs"),
      import("shiki/langs/javascript.mjs"),
      import("shiki/langs/typescript.mjs"),
      import("shiki/langs/python.mjs"),
      import("shiki/langs/go.mjs"),
      import("shiki/langs/http.mjs"),
    ]);

    return createHighlighterCore({
      themes: [githubLight.default, githubDark.default],
      langs: [
        json.default,
        bash.default,
        javascript.default,
        typescript.default,
        python.default,
        go.default,
        http.default,
      ],
      langAlias: {
        sh: "bash",
        shell: "bash",
        curl: "bash",
        js: "javascript",
        ts: "typescript",
        py: "python",
        golang: "go",
      },
      engine: createJavaScriptRegexEngine({ forgiving: true }),
    });
  },
});

export const OpenAPIPage = createOpenAPIPageBase({
  shiki: lightShikiFactory,
});
