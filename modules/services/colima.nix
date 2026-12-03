{
  config,
  lib,
  pkgs,
  ...
}:

let
  jsonFormat = pkgs.formats.json { };
in
{
  services.colima = {
    enable = true;
    # XDG_CONFIG_HOME を設定しているシェルから colima を使っていた頃の VM をそのまま引き継ぐ
    colimaHomeDir = "${config.xdg.configHome}/colima";
    profiles.default = {
      isActive = true;
      isService = true;
      setDockerHost = true;
      # 読み取り専用の colima.yaml だと、手動の `colima start` が設定の保存に失敗して起動できない
      mutableSettings = true;
      settings = {
        arch = "aarch64";
        runtime = "docker";
        cpu = 4;
        memory = 6;
        disk = 100;
        vmType = "vz";
        rosetta = true;
        mountType = "virtiofs";
      };
    };
  };

  home = {
    packages = with pkgs; [
      docker
      docker-credential-helpers
    ];

    sessionVariables = {
      # Ryuk コンテナは DOCKER_HOST のホスト側パスを VM 内でマウントできない
      TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE = "/var/run/docker.sock";
    };

    # `docker login` が config.json を書き換えるため、読み取り専用のシンボリックリンクにはせずマージする
    activation.dockerConfig = lib.hm.dag.entryAfter [ "linkGeneration" ] (
      lib.hm.generators.mkImpureConfigMerger {
        inherit pkgs;
        format = "json";
        empty = "{}";
        jqOperation = "$dynamic * $static";
        path = "${config.home.homeDirectory}/.docker/config.json";
        staticSettings = jsonFormat.generate "docker-config.json" {
          credsStore = "osxkeychain";
        };
        mode = "600";
      }
    );
  };
}
