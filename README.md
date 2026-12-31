## macOS · Codex 一键安装版

[下载 Mac 安装包](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1-macos.2/Plugin-crew-quota-v1.3.1-macos.2-Universal.zip) · [SHA-256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1-macos.2/SHA256SUMS.txt) · [Mac 构建源码](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1-macos.2/Plugin-crew-quota-v1.3.1-macos.2-Source.zip) · [Windows 和原版脚本下载](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/tag/v1.3.1)

1. 在已能使用 Codex 的 Mac 上解压 **Universal.zip**，双击 **Crew + Quota.app**。内置 Node.js，安装时无需下载额外依赖。
2. 选择「不使用 DeepSeek」即可跳过密钥、派工和余额查询。选择「接入 DeepSeek」时，在安装器中输入自己的密钥，保存到当前用户的 macOS 钥匙串。付费调用需另行授权。重新打开安装器可以更换密钥、停用或恢复。
3. 在 Codex 新开对话，试试 `$crew 只检查本机状态，不派工` 和 `$quota 查看本机用量`。

**测试版**面向 macOS 13.5 及以上版本，提供 Apple Silicon 和 Intel 组件。已在 Apple Silicon 上离线测试，Intel 未实机验证，密钥写入及线上服务仅做模拟测试。遇到已有的其他版本或本地改动时，安装器会停止并保留原文件。安装器仅配置 Codex，其他应用入口请用原版脚本包。

应用只有本地临时签名，未使用 Developer ID 签名，未经 Apple 公证，macOS 可能阻止启动。请先核对来源和校验值，若提示文件损坏或会损害电脑，请停止安装。[Apple 安全说明](https://support.apple.com/zh-cn/102445)

## macOS · Standalone installer for Codex

[Download for Mac](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1-macos.2/Plugin-crew-quota-v1.3.1-macos.2-Universal.zip) · [Checksums](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1-macos.2/SHA256SUMS.txt) · [Mac-specific source](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1-macos.2/Plugin-crew-quota-v1.3.1-macos.2-Source.zip) · [Windows and original setup scripts](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/tag/v1.3.1)

Unzip the **Universal.zip** asset and open **Crew + Quota.app**. Codex is required. Node.js is included. Choose **不使用 DeepSeek** to skip DeepSeek or **接入 DeepSeek** to save your own API key in the local macOS Keychain. Paid calls need separate approval. Reopen the installer to change your choice. In a fresh Codex conversation, try `$quota show local usage`.

This prerelease targets macOS 13.5 or newer. Offline installation was tested on Apple Silicon. Intel hardware remains untested. Keychain writes and online services were simulated. The installer stops if it finds unrecognized skill files. For other host applications, use the original setup scripts.

This build has an ad hoc signature and no Apple notarization. macOS may block it. Verify the source and checksum before installation. Stop if macOS reports damage or malware. [Apple safety guidance](https://support.apple.com/102445)
