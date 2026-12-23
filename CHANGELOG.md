# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html). Version 1.x speaks SendKuy API v1.

## [1.1.1] - 2026-12-23

### Changed

- Requests now go to `https://api.sendkuy.com/v1`, the new official address of the API. `https://app.sendkuy.com/api/v1` keeps working. If your firewall only allows `app.sendkuy.com`, allow `api.sendkuy.com` too, or set `SENDKUY_BASE_URL` to `https://app.sendkuy.com/api/v1`.

## [1.1.0] - 2026-12-21

### Added

- Seven tools for running a business from an AI app: `sendkuy_list_conversations`, `sendkuy_get_conversation` and `sendkuy_reply_conversation` for the inbox, `sendkuy_create_contact` and `sendkuy_update_contact` for contacts, and `sendkuy_create_group` and `sendkuy_add_to_group` for groups. None of them deletes anything.
- `manifest/tools.json` and `manifest/tool-fixtures.json`: every tool's definition and recorded behaviour, shared with the hosted server at `https://mcp.sendkuy.com` so both answer the same way.
- `server.json` lists the hosted server under `remotes`.

### Changed

- Tools that send, cancel or start something (`sendkuy_send_message`, `sendkuy_send_batch`, `sendkuy_cancel_message`, `sendkuy_send_verification`, `sendkuy_check_verification`, `sendkuy_start_campaign`, `sendkuy_control_campaign`) are now marked `destructiveHint: true`. MCP clients that honour the hint ask for confirmation before calling them.

## [1.0.2] - 2026-12-17

### Changed

- `sendkuy_send_message` now says that `template_id` cannot be combined with `media`, and that a template whose header is an image, video or document takes it in `template_parameters.header`. SendKuy refuses the combination instead of dropping the media.

## [1.0.1] - 2026-11-04

### Changed

- An invalid or revoked key, a key without `account:read`, or SendKuy being unreachable at start-up no longer stops the server. It starts, lists every tool, and answers each call with the reason, so MCP clients show the problem instead of a server that failed to launch.

## [1.0.0] - 2026-10-29

### Added

- 17 tools over SendKuy API v1: send a message or a batch of up to 500, read and cancel messages, send and check OTP codes, check WhatsApp numbers, find contacts, list templates and groups, start, monitor, pause, resume and cancel campaigns, read the account and its credits, and read webhook deliveries.
- Tools follow the scopes of the API key: a key with read scopes only never lists a tool that sends.
- `dedupe_key` on the tools that send, so an agent that retries a step does not send twice.
- Starts without `SENDKUY_API_KEY` and lists every tool, answering each call with an error until a key is set.
- An MCPB bundle for one-click install in Claude Desktop.
