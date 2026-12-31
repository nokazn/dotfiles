{
  description = "dotfiles of nokazn";

  inputs = {
    nixpkgs.url = "github:nixos/nixpkgs/nixos-unstable";

    # In nixpkgs-unstale all packages are built for supported platforms including darwin
    # https://discourse.nixos.org/t/differences-between-nix-channels/13998/5
    nixpkgs-darwin.url = "github:nixos/nixpkgs/nixpkgs-unstable";
    # TODO: [NixOS/nixpkgs#607201, NixOS/nixpkgs#607394] Remove once colima (via gfxstream) and turbo build on the latest nixpkgs
    nixpkgs-fallback.url = "github:nixos/nixpkgs/1e69be93f90631933f1b6cb823bc985c152d2575";
    nix-darwin = {
      url = "github:lnl7/nix-darwin";
      inputs.nixpkgs.follows = "nixpkgs-darwin";
    };

    home-manager = {
      url = "github:nix-community/home-manager/master";
      inputs.nixpkgs.follows = "nixpkgs";
    };

    flake-utils.url = "github:numtide/flake-utils";
    devshell.url = "github:numtide/devshell";
  };

  outputs =
    {
      nixpkgs,
      nixpkgs-darwin,
      nixpkgs-fallback,
      nix-darwin,
      home-manager,
      flake-utils,
      ...
    }:
    let
      USER = "runner";
      # this line is replaced by the real user name as fallback
      user = {
        # this line is replaced by the real user name as fallback
        name = "${USER}";
      };
      # whether username is the one in GitHub Actions
      isCi = user.name == "runner";
      # this line is replaced by the real user name as fallback
      HOST = "${HOST}";
      nix = {
        version = "26.05";
      };
      allowUnfreePredicate =
        pkg:
        builtins.elem (pkg.pname or (nixpkgs.lib.getName pkg)) [
          "claude-code"
        ];
      overlays = [
        (_: prev: {
          inherit (nixpkgs-fallback.legacyPackages.${prev.stdenv.hostPlatform.system}) colima turbo;
        })
      ];
      profiles = [
        "minimum"
        "private"
        "work"
      ];
      getProfileSuffix = profile: if profile == "minimum" then "" else "-${profile}";
      getWslSuffix = isWsl: if isWsl then "-wsl" else "";
      homeManagerConfigurations = (
        home: {
          home-manager = {
            useGlobalPkgs = true;
            useUserPackages = true;
            users = {
              ${user.name} = home;
            };
          };
        }
      );
    in
    {
      # For user environments
      # - home-manager switch .#${USER}
      # - home-manager switch .#${USER}-private
      # - home-manager switch .#${USER}-work
      # - home-manager switch .#${USER}-wsl
      # - home-manager switch .#${USER}-private-wsl
      # - home-manager switch .#${USER}-work-wsl
      # For GitHub Actions
      # - home-manager switch .#runner
      # - home-manager switch .#runner-wsl
      homeConfigurations =
        let
          generateConfiguration = (
            { isWsl, profile }:
            let
              pkgs = import nixpkgs {
                system = "x86_64-linux";
                inherit overlays;
                config.allowUnfreePredicate = allowUnfreePredicate;
              };
              overrides = import ./modules/overrides {
                inherit pkgs;
                lib = pkgs.lib;
              };
            in
            {
              name = user.name + (getProfileSuffix profile) + (getWslSuffix isWsl);
              value = home-manager.lib.homeManagerConfiguration {
                inherit pkgs;
                modules = [
                  ./home/linux.nix
                ];
                extraSpecialArgs = {
                  inherit nix;
                  meta = {
                    inherit
                      user
                      isWsl
                      isCi
                      profile
                      ;
                  };
                  overrides = builtins.attrValues overrides;
                };
              };
            }
          );
        in
        builtins.listToAttrs (
          builtins.concatMap (
            profile:
            builtins.map (isWsl: generateConfiguration { inherit isWsl profile; }) [
              true
              false
            ]
          ) profiles
        );

      # For darwin
      # - darwin-rebuild switch .#${HOST}
      # - darwin-rebuild switch .#${HOST}-private
      # - darwin-rebuild switch .#${HOST}-work
      # For GitHub Actions
      # - darwin-rebuild switch .#${HOST}
      darwinConfigurations =
        let
          system = "aarch64-darwin";
          pkgs = import nixpkgs-darwin {
            inherit system overlays;
            config.allowUnfreePredicate = allowUnfreePredicate;
          };
          overrides = import ./modules/overrides {
            inherit pkgs;
            lib = pkgs.lib;
          };
          generateDarwinConfiguration = (
            profile:
            let
              meta = {
                inherit user isCi profile;
                isWsl = false;
              };
            in
            {
              name = HOST + (getProfileSuffix profile);
              value = nix-darwin.lib.darwinSystem {
                inherit system pkgs;
                modules = [
                  ./hosts/darwin
                  home-manager.darwinModules.home-manager
                  (homeManagerConfigurations (
                    import ./home/darwin.nix {
                      inherit pkgs nix meta;
                      lib = pkgs.lib;
                      overrides = builtins.attrValues overrides;
                    }
                  ))
                ];
                specialArgs = { inherit nix meta; };
              };
            }
          );
        in
        builtins.listToAttrs (builtins.map generateDarwinConfiguration profiles);
    }
    // (flake-utils.lib.eachDefaultSystem (
      system:
      let
        pkgs = import nixpkgs {
          inherit system;
          config.allowUnfreePredicate = allowUnfreePredicate;
        };
        overrides = import ./modules/overrides {
          inherit pkgs;
          lib = pkgs.lib;
        };
      in
      {
        packages = overrides // import ./modules/node/npm.nix { inherit pkgs; };
        # `nix run --inputs-from .` ignores `follows` and fetches another nixpkgs pinned by each input's own lock file
        apps =
          if builtins.match ".*-darwin" system != null then
            {
              darwin-rebuild = {
                type = "app";
                program = "${nix-darwin.packages.${system}.darwin-rebuild}/bin/darwin-rebuild";
              };
            }
          else
            {
              home-manager = {
                type = "app";
                program = "${home-manager.packages.${system}.home-manager}/bin/home-manager";
              };
            };
        devShells.default = pkgs.mkShell {
          buildInputs = with pkgs; [
            gnumake
            shellcheck
            shfmt
            nixfmt
            yamlfmt
            dprint
            pre-commit
            treefmt
            pnpm
          ];
        };
      }
    ));

  nixConfig = {
    experimental-features = [
      "nix-command"
      "flakes"
    ];
    # https://nixos.org/manual/nix/stable/command-ref/conf-file.html#conf-auto-optimise-store
    auto-optimise-store = true;
    eval-cache = true;
  };
}
