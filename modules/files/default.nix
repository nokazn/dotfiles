{ pkgs, lib, meta, config, ... }:

let
  fileSourceList =
    let
      toSourcePath = file: builtins.toString ./../../unix + ("/" + file);
      files =
        let
          files = builtins.readFile ./files.txt;
        in
        builtins.filter
          (file:
            let
              # `# `で始まるファイルはhome-managerによって生成されるのでここでは無視する
              ignored = (builtins.match "^#[[:space:]]+(.+)" file) != null;
              # プロジェクトルート基準でファイルが存在するか
              exists = builtins.pathExists (toSourcePath file);
              copiable =
                if !ignored && !exists then
                  throw "No file: ${file}"
                else !ignored && exists;
            in
            file != "" && copiable
          )
          (lib.splitString "\n" files);
      onChange = file:
        (lib.optionalString
          (!meta.isCi)
          (if pkgs.stdenv.hostPlatform.isDarwin then
            ''
              /usr/bin/sudo /bin/chmod -h +w '${file}'
            ''
          else
            ''
              /usr/bin/sudo chmod +w '${file}'
            '')
        );
    in
    builtins.map
      (file: {
        name = file;
        value = {
          # https://discourse.nixos.org/t/how-to-refer-to-current-directory-in-shell-nix/9526
          source = toSourcePath file;
          target = file;
          onChange = onChange file;
        };
      })
      files;
  # Read and written in place so that edits made by Claude Code show up as repository diffs
  writableFiles = {
    ".claude/settings.json".source =
      config.lib.file.mkOutOfStoreSymlink "${config.home.homeDirectory}/dotfiles/unix/.claude/settings.json";
  };
in
builtins.listToAttrs fileSourceList // writableFiles
