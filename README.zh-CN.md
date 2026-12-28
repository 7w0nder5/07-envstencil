# EnvStencil · 部署前查出漏配的环境变量

本地能启动，部署时才发现忘了配置 `DATABASE_URL`。把必需的键名放进一份 JSON 清单，EnvStencil 就能在 CI 中列出缺失和多余的键。报告不包含变量值，程序也不会把配置加载进 `process.env`。

[English](README.md)

## 跑一次缺项检查

使用 Node.js 22.21.0 或更高版本。示例文件只有 `NODE_ENV`，因此下面的命令返回 `1`。

```sh
node ./src/cli.js check ./examples/local.env --contract ./examples/env.contract.json
```

```json
{"missing":["DATABASE_URL"],"unexpected":[]}
```

## 变量缺失，还是值配置错误？

示例缺少 `DATABASE_URL`。默认检查只核对键名。若部署时不能接受空值，在命令末尾加上 `--require-nonempty`。

```sh
node ./src/cli.js check ./.env --contract ./env.contract.json --require-nonempty
```

用下文的清单核对 `DATABASE_URL=` 和 `NODE_ENV=production` 时，返回 `{"missing":[],"unexpected":[],"empty":["DATABASE_URL"]}`，退出码为 1。只有文件中已声明的必需键会列在 `empty` 中。重复声明取最后一次解析结果，引号内纯空白算空值，`0` 和 `false` 算已填写。数据库能否连通需要另行验证。

[样例配置](examples/local.env) · [键名清单](examples/env.contract.json) · [解析逻辑](src/environment.js) · [测试](tests/environment.test.js)

在源码根目录运行 `npm run demo`。第一次，临时样本少了 `DATABASE_URL`，同时多出 `DEPLOY_REGION`，检查返回 `1`。第二次删掉多余键，补入空值 `DATABASE_URL=`，检查就返回 `0`。这两次检查只读取自动生成的样本，脚本会核对实际输出并清理临时文件。测试套件也会执行相同流程并核对精确输出，避免说明中的边界静默漂移。

## 检查自己的配置

创建 `env.contract.json` 等合同文件：

```json
{
  "schemaVersion": 1,
  "keys": [
    "DATABASE_URL",
    "NODE_ENV"
  ]
}
```

检查一个环境文件：

```sh
node ./src/cli.js check ./.env --contract ./env.contract.json
```

如需从现有环境文件起草合同，可把只含键名的结果写入文件，并在用于 CI 前人工复核：

```sh
node ./src/cli.js contract ./.env.example > ./env.contract.json
```

该命令只解析指定文件并输出排序后的键名，不会输出环境变量值。

从仓库安装后，可通过 `envstencil` 可执行文件使用相同的四种调用形态：

```text
envstencil check <env-file> --contract <contract.json> [--require-nonempty]
envstencil contract <env-file>
envstencil --help
envstencil --version
```

参数和选项位置固定，必须严格按上述顺序提供。

## 合同格式

顶层对象必须只包含 `schemaVersion` 和 `keys`；输入中的成员顺序不影响语义。`schemaVersion` 必须使用精确的 JSON 数字词法 `1`，`1.0`、`1e0` 等数值等价写法会被拒绝。

`keys` 是包含零个或多个字符串的数组。每个字符串都必须匹配 `^[A-Za-z_][A-Za-z0-9_]*$`、仅出现一次，并按原始 UTF-8 字节比较严格递增。EnvStencil 拒绝额外字段以及任意深度的重复 JSON 对象成员名。合同 JSON 的解析深度上限为 256。

## 解析与文件边界

环境文件语法采用 Node.js 的稳定版 [`util.parseEnv`](https://nodejs.org/download/release/v22.21.0/docs/api/util.html#utilparseenvcontent) 实现。解析出的环境键必须匹配与合同键相同的键名表达式。重复声明遵循 `parseEnv` 行为：最后一次声明成为解析结果，EnvStencil 不会单独报告重复声明。

`parseEnv` 在解析时必然会短暂创建值。EnvStencil 只保留结果中的键名：它绝不打印或持久化值，不将值写入 `process.env`，也不执行变量展开。

环境文件与合同文件都必须是普通叶节点文件，不能是符号链接；父级路径分量中的符号链接可正常解析。每份原始输入最大为 1,048,576 字节，超过此上限会在解析前被拒绝。读取有明确边界，并会在读取前后复核文件类型、大小、设备号、inode、修改时间和状态变更时间；读取期间发生变化会报错。

两份输入都必须是严格 UTF-8，且不得以 UTF-8 BOM 开头。两次读取并发执行。较慢的读取结束后，程序再次检查两个原始路径，防止较早读完的文件在等待期间被替换或修改。两份输入同时读取失败时，固定优先报告环境文件错误。读取可能更新文件访问时间。这些检查可减少意外竞态。恶意并发文件系统变化不在 EnvStencil 的安全边界内。

生成的合同 JSON 连同末尾 LF 也受相同的 1,048,576 字节上限约束。若完整输出超过上限，`contract` 以状态 `2` 退出且标准输出保持为空，因此每份成功生成的合同都能被后续检查读取。

## 输出与退出码

每次完整检查都会向标准输出写入一个紧凑 JSON 对象并以 LF 结尾。对象键顺序固定：

```json
{"missing":[],"unexpected":[]}
```

`contract` 输出同样紧凑、以 LF 结尾且可供后续检查直接读取的合同：

```json
{"schemaVersion":1,"keys":["DATABASE_URL","NODE_ENV"]}
```

所有数组都只包含键名，并按原始 UTF-8 字节排序。退出状态如下：

| 状态 | 含义 |
| ---: | --- |
| `0` | 键名一致且通过指定的检查，或 `contract`/`--help`/`--version` 成功完成。 |
| `1` | 键名集合不同，或启用非空检查时发现必需键为空。 |
| `2` | 调用、路径、I/O、UTF-8、JSON、合同或环境文件解析失败。 |

状态为 `2` 时，标准输出为空，标准错误仅有一行，格式为 `envstencil: ...`。诊断不包含环境变量值或上游解析器的原始错误，但可能包含文件路径。

## 安全边界

EnvStencil 核对键名，并可按需指出空值。它不能证明文件由谁创建，不能证明值安全或正确，也不能证明合同完整。生成的合同只反映读取时指定环境文件中的键名，使用前必须复核。键名和文件路径本身也可能敏感，应相应保护结果日志和合同文件。

漏洞报告方式与完整边界见 [SECURITY.md](SECURITY.md)。

## 相关工具与有意收窄的范围

EnvStencil 使用 Node.js [`util.parseEnv`](https://nodejs.org/download/release/v22.21.0/docs/api/util.html#utilparseenvcontent) 解析环境文件，并将自身职责限定在比以下项目更窄的范围内：

| 项目 | 官方仓库说明的范围 | EnvStencil 的更窄范围 |
| --- | --- | --- |
| [dotenv-linter](https://github.com/dotenv-linter/dotenv-linter) | 检查、修复和比较 `.env` 文件中的 lint 问题。 | 只比较一个解析后的键集合与一份 JSON 合同，绝不修复文件。 |
| [dotenv-safe](https://github.com/rolodato/dotenv-safe) | 加载 `.env`，从 `.env.example` 读取必需名称，并检查最终环境。 | 不加载 `process.env`；只比较指定文件与显式 JSON 键列表。 |
| [dotenvx](https://github.com/dotenvx/dotenvx) | 加载环境配置，并支持加密 `.env` 值。 | 不加载、加密、解密、携带运行或以其他方式管理值。 |

EnvStencil 不能直接替代上述任何工具。

## 非目标

EnvStencil 不提供：

- 类型、默认值、格式或强度校验。
- 变量展开或 `process.env` 加载；
- 从源码、目录扫描或 profile 推断合同；生成合同只读取一个明确指定的环境文件；
- 加密、脱敏、秘密检测或秘密存储；
- 环境文件重复声明诊断；
- 修复、文件写入或原地更新；
- 网络访问或从标准输入读取文件。

## 开发验证

```sh
npm test
npm run test:coverage
npm run check
npm run test:package
npm pack --dry-run
```

本仓库采用 [MIT License](LICENSE)，版本记录见 [CHANGELOG.md](CHANGELOG.md)。


---

[全部项目](https://github.com/7w0nder5)　·　[持续集成](https://github.com/7w0nder5/07-envstencil/actions)
