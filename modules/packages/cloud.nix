{ pkgs, ... }:

let
  enableOptional = false;
in
with pkgs;
[
  aws-vault # A vault for securely storing and accessing AWS credentials in development environments
  awscli2
  cf # Command-line interface for the Cloudflare API and Workers
]
# Kept out by default because each pulls in a large closure on every nixpkgs update
++ lib.optionals enableOptional [
  aws-mfa # Manage AWS MFA Security Credentials
  google-cloud-sdk
]
