#!/usr/bin/env bash
set -euo pipefail

echo "Installing all skills from obra/superpowers..."
skills add obra/superpowers -g -y

echo "Installing skill-creator from anthropics/skills..."
skills add anthropics/skills -g -y --skill skill-creator

echo "Installing playwright skills from openai/skills..."
skills add openai/skills -g -y --skill \
    playwright-interactive screenshot playwright

echo "Installing find-skills from vercel-labs/skills..."
skills add vercel-labs/skills -g -y --skill find-skills

echo "Installing gh-stack from github/gh-stack..."
skills add github/gh-stack -g -y --skill gh-stack

echo "Installing show-me from humanlayer/skills..."
skills add humanlayer/skills -g -y --skill show-me

echo "Installing archify from archify.si..."
skills add https://archify.si -g -y --skill archify

echo "Done."
