{
  description = "holo-inspector: a browser inspector for a running Holochain conductor";

  # Same pin as nixos-holochain, so that flake can take this one as an input
  # and share a single nixpkgs.
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.05";

  outputs = { self, nixpkgs }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" "x86_64-darwin" "aarch64-darwin" ];
      forAllSystems = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in
    {
      packages = forAllSystems (pkgs:
        let
          holo-inspector = pkgs.buildNpmPackage {
            pname = "holo-inspector";
            version = (builtins.fromJSON (builtins.readFile ./package.json)).version;

            src = pkgs.lib.fileset.toSource {
              root = ./.;
              fileset = pkgs.lib.fileset.unions [
                ./package.json
                ./package-lock.json
                ./tsconfig.build.json
                ./bin
                ./src
                ./scripts/postbuild.mts
                ./README.md
                ./LICENSE.md
              ];
            };

            # Playwright is only for the screenshot script; never run install scripts.
            npmFlags = [ "--ignore-scripts" ];
            npmDepsHash = "sha256-tdc+x/0Q2Ucia2Sr7BcNb1mD+7CSbZn3+n2aNhuywNA=";

            # postbuild.mts is TypeScript run by node itself, which needs type stripping (node >= 22.18).
            nodejs = pkgs.nodejs_24;
            nativeBuildInputs = [ pkgs.makeWrapper ];

            # buildNpmPackage's own install step is replaced: we keep the compiled
            # dist/ and the pruned (runtime-only) node_modules together, because the
            # server resolves cytoscape from dist/ by Node resolution.
            installPhase = ''
              runHook preInstall
              npm prune --omit=dev --offline --ignore-scripts
              lib=$out/lib/node_modules/holo-inspector
              mkdir -p $lib $out/bin
              cp -r dist node_modules package.json $lib/
              makeWrapper ${pkgs.nodejs_24}/bin/node $out/bin/holo-inspector \
                --add-flags $lib/dist/bin/holo-inspector.mjs
              runHook postInstall
            '';

            meta = {
              description = "A browser inspector for a running Holochain conductor";
              # CAL-1.0 is an OSI-approved open source license that nixpkgs does not list.
              license = {
                shortName = "CAL-1.0";
                fullName = "Cryptographic Autonomy License v1.0";
                spdxId = "CAL-1.0";
                url = "https://spdx.org/licenses/CAL-1.0.html";
                free = true;
              };
              mainProgram = "holo-inspector";
            };
          };
        in
        {
          inherit holo-inspector;
          default = holo-inspector;
        });

      apps = forAllSystems (pkgs: {
        default = {
          type = "app";
          program = "${self.packages.${pkgs.stdenv.hostPlatform.system}.holo-inspector}/bin/holo-inspector";
        };
      });

      devShells = forAllSystems (pkgs: {
        default = pkgs.mkShell {
          packages = [ pkgs.nodejs_24 pkgs.bun ];
        };
      });
    };
}
