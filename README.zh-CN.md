# Blockchain Verifiable Signal

找回量化研究资料，核对登记版本，并用链上规则约束信号的使用。

**[English](README.md)** · **[在线体验 Signal Archive](https://blockchain-verifiable-signal.onrender.com/)** · **[网站操作手册](docs/platform-user-guide.zh-CN.md)**

[![平台自动检查](https://github.com/ew-wlee/Blockchain-Verifiable-Signal/actions/workflows/platform.yml/badge.svg?branch=main)](https://github.com/ew-wlee/Blockchain-Verifiable-Signal/actions/workflows/platform.yml)

## 这个项目解决什么问题

一份量化策略报告发布以后，其他人要检查回测结果，首先得拿到当时使用的行情、买卖信号和结果文件。如果文件丢了，或者后来被替换过，核对就很困难。

本项目把一套固定的 BTC/ETH 研究资料打包，将文件的数字指纹登记到以太坊 Sepolia 测试网，再通过纠删码把资料变成带有冗余的碎片。部分存储节点出故障后，只要还有足够的有效碎片，就能重建文件，并检查它们是否与登记时的版本一致。

**资料保存在链下，链上保存版本指纹。** 网页端 Signal Archive 将恢复与核对流程开放给访客，无需下载仓库或准备开发环境。

## 可以体验哪些功能

- **恢复资料：** 先把已登记的研究资料包准备成六个存储碎片，再主动模拟故障，最后运行实际的 Reed–Solomon 解码与文件校验。可以比较完整存储、部分故障和碎片不足的情况；成功后可下载重建出的六个文件。
- **核对版本：** 在浏览器中计算 manifest（资料包清单）的 SHA-256 指纹，与实时查询的 Sepolia 登记记录比较。完整资料包的检查由恢复流程完成，使用保存的链上登记快照。
- **按规则使用信号：** `SignalGate` 合约检查信号是否提前登记、提交者是否正确、时间是否有效，以及是否已使用过。这里只记录模拟操作，不买卖真实资产。网站已配置共享门控合约，访客无需自行部署或填写地址；登记和使用需要自己的钱包与 Sepolia 测试币，具体见[中文操作手册](docs/platform-user-guide.zh-CN.md)。

## 从哪里开始

**直接体验：** 打开[网站](https://blockchain-verifiable-signal.onrender.com/)，依次点击 **Prepare demo data**（准备资料）、选择 **Partial failure**、点击 **Simulate failure**（应用故障），最后点击 **Recover research files**（恢复资料）。恢复与文件指纹核对都不需要钱包。各按钮的操作顺序、预期结果和下载说明见[中文操作手册](docs/platform-user-guide.zh-CN.md)。免费服务闲置后可能休眠，首次打开需要等待唤醒。

**本地运行：** 安装 Node.js 22、npm 和 Python 3.12，在仓库根目录执行：

```bash
npm ci
npm run web:build
python -m web_service.server
```

随后打开 `http://127.0.0.1:8080`。如果系统中的 Python 3.12 命令叫 `python3`，替换最后一行的 `python` 即可。网页服务无需额外安装 Python 包，也不需要下载模型。部署到公网可参考[中文 Render 教程](docs/free-platform-deployment.zh-CN.md)。

## 实验说明了什么

现有评估比较了 **RS(2,4)、RS(3,6) 和两份完整副本**：两种环境共 **18,000 次尝试**，使用相同资料包，文件载荷的存储开销均为 **2 倍**。结果附有独立重跑核对和按随机种子计算的 95% 置信区间。

正常条件下，两种纠删码方案的恢复率略高；压力条件下，双副本的恢复率更高，通信开销也更低。在这些测试中，没有接受错误对象。因此，本项目展示的是不同方案的取舍，而不是纠删码在所有情况下都更好。具体数值、图表和假设见[实验报告](report/04-member3-evaluation.md)，重复实验的方法见[复现说明](docs/part3-reproduction.md)。

这些结论有明确范围：存储节点与延迟是模拟的；链上指纹证明的是登记版本是否一致，不证明原始数据真实、模型预测准确或策略盈利。浏览器中的 manifest 核对只覆盖清单文件本身。恢复模型依赖可信的链上快照和片段目录，并假设三个验证者诚实在线，尚未覆盖共享基础设施故障或完整拜占庭共识。共享门控合约已部署到 Sepolia 并配置给网站；本地合约测试已有覆盖，但尚不宣称完成公网双钱包的整套验收。

## 团队贡献

- **LI Zeyuan：** 完成数据与信号流程、回测、资料打包和链上登记；实现并部署公开网页，完成 SignalGate 的实现、网站接入及 Sepolia 部署。
- **QIAN Zhukang：** 完成纠删码恢复、片段校验、存储故障模拟、双副本基线及恢复演示。
- **MA Xujia：** 完成实验运行、结果审计、统计分析、复现验证及报告材料整合。

## 文档与代码

- [网站操作手册（简体中文）](docs/platform-user-guide.zh-CN.md)：按网页按钮逐步说明恢复、核对与信号使用。
- [网站操作手册（英文）](docs/platform-user-guide.md)：恢复、核对、门控部署及钱包操作。
- [免费部署教程（中文）](docs/free-platform-deployment.zh-CN.md)：Render 配置与共享门控地址设置。
- [实验复现说明](docs/part3-reproduction.md)：实验执行、结果审计、统计分析与独立重跑。
- [应用流程](docs/member1-pipeline.md)与[交付审查](report/03-member1-review.md)：行情、模型、信号、资料打包及独立检查的覆盖范围。
- [恢复方案设计](report/02-member2-retrieval.md)与[项目报告](report/final-report.md)：方法、证据与限制。

代码按功能分为[应用生成](src/signal_pipeline/)、[恢复](retrieval/)、[评估](evaluation/)、[合约](contracts/)、[网页](web/src/)和 [Python 服务](web_service/)。已有实验资料与链上登记记录分别保存在 [artifacts](artifacts/) 和 [deployments](deployments/) 中。
