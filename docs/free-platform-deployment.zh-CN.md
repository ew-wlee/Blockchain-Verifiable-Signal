# Signal Archive 免费部署教程

本教程把仓库中的网页和 Python 服务一起部署到 Render，并通过浏览器钱包把新增的 SignalGate 部署到 Sepolia。无需购买域名，也不需要把私钥交给网站、Render 或其他组员。

## 0. 哪些部分已经准备好

- 网页源码：`web/src/`；英文界面，适合课程展示。
- Python 服务：`web_service/`，复用现有纠删码与资料校验程序，仅开放三个固定场景。
- 合约：`contracts/SignalGate.sol`，附自动测试。
- 部署文件：仓库根目录的 `Dockerfile` 和 `render.yaml`。
- 镜像构建会编译合约并生成网页，运行时只需要 Python 标准库，不下载模型。

源码准备完成不代表公网部署或 Sepolia 新合约已经完成。看到 Render 的运行网址、以及新合约的成功交易回执后，才算完成对应步骤。

## 1. 免费方案及限制

采用 **一个 Render Free Web Service** 同时运行网页和 Python API。Render 提供 HTTPS 和 `onrender.com` 子域名。不要创建两个服务，也不要选择 Static Site，因为后者不能运行 Python 服务。

根据 2026-11-30 查阅的官方说明：

- 免费 Web Service 闲置 15 分钟后休眠，再访问时需要等待唤醒，通常约一分钟，实际时间可能更长。
- 每个 workspace 每月共享 750 免费实例小时；其他免费服务也会消耗这份额度。
- 免费服务可能重启，文件系统不是持久存储。本项目不依赖服务器保存用户文件，链上记录保存在 Sepolia；信号 ticket 则由用户下载保存。
- 不购买付费实例、不添加数据库或磁盘。若账号验证要求与页面描述不同，按 Render 当时实际提示处理；不要为了课程展示误选付费升级。

官方参考：[Free services](https://render.com/docs/free)、[Web services](https://render.com/docs/web-services)、[首次部署](https://render.com/docs/your-first-deploy)。

## 2. 注册 Render 并连接 GitHub

1. 打开 [Render](https://render.com/)，点击 Get Started / Sign Up。
2. 使用 GitHub 登录，完成你自己的账号确认。注册条款、验证码和其他身份验证由你本人处理。
3. 进入 Dashboard，选择 **New → Web Service**。
4. 若需要连接 GitHub，仅授权本项目仓库 `ew-wlee/Blockchain-Verifiable-Signal` 即可，无需授予所有仓库访问权。
5. 平台代码当前位于 `public-signal-platform` 分支；合并到 `main` 后可选择 `main`。选择的分支必须包含根目录的 `Dockerfile`。

如果仓库是公开的，也可以在 Web Service 的公开 Git URL 入口粘贴仓库地址，减少授权范围。分支仍需选对。

## 3. 创建免费 Web Service

填写或确认：

- **Name**：例如 `signal-archive-ew-wlee`，若重名换一个名称。
- **Branch**：`public-signal-platform`；合并后可改为 `main`。
- **Root Directory**：留空，使用仓库根目录。
- **Language / Runtime**：Docker。
- **Dockerfile Path**：`./Dockerfile`。
- **Instance Type**：Free。
- **Health Check Path**：`/api/health`，若创建页没有该项，可部署后在设置中填写。

在 Environment 中添加：

```text
HOST=0.0.0.0
PORT=8080
SEPOLIA_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
```

此时先不填 `SIGNAL_GATE_ADDRESS`。**不添加 `SEPOLIA_PRIVATE_KEY`、助记词或钱包密码。** 网站使用用户自己的钱包签名，不需要服务器私钥。

点击 Deploy Web Service。首次需要安装 Node 依赖、下载 Solidity 编译器和构建镜像，请等待部署完成。成功后打开 Render 给出的 HTTPS 网址。

仓库也提供 `render.yaml`，熟悉 Blueprint 的成员可以使用 **New → Blueprint**，选择正确分支后导入；新用户按上面的 Web Service 操作更容易确认各项设置。

## 4. 先检查无需钱包的功能

### 恢复资料

1. 打开 Recover files。
2. 选择 All nodes available，点击 Recover research files，应显示恢复成功。
3. 选择 Partial failure，再运行，应显示坏片段被过滤并成功恢复。
4. 点击 Download recovered files，解压后应有六个文件。
5. 选择 Not enough fragments，应显示拒绝恢复，不提供恢复文件下载。
6. 成功恢复后点击 Check against live Sepolia。查询成功会显示实际区块号；查询失败会显示不可用，不会冒充链上验证通过。

页面中的毫秒是原模型定义的模拟服务时间，不是网站请求实际耗时。固定场景结果会缓存在当前进程内；首次执行实际恢复并检查文件，后续可复用同一结果。

### 核对文件指纹

1. 打开 Verify a version。
2. 点击 Download the registered sample manifest，保存文件。
3. 选择该文件，点击 Verify against Sepolia，应显示 Live Sepolia match。
4. 在本地复制一份，改动任意一个字符或增加换行，再选择修改版检查，应显示不匹配。

文件不会上传到服务器，浏览器自己计算 SHA-256。此入口仅核对 manifest 字节；它不单独证明其他五个文件正确，也不证明回测收益或数据来源真实。

## 5. 部署 SignalGate：只需一位组员操作一次

前提：使用安装了 Ethereum 钱包扩展的普通浏览器，钱包内有少量 **Sepolia 测试 ETH**。内嵌浏览器可能没有钱包，请改用安装钱包扩展的 Chrome 等浏览器。测试币不是主网资金；不要为本演示购买或转入主网 ETH。

1. 打开平台的 Signal gate。
2. 点击 Connect wallet，确认连接的是你自己的钱包，网络切换到 Sepolia。
3. 在 Advanced setup 中点击 Deploy gate with wallet。
4. 网站会说明这是 Sepolia 部署；钱包会展示交易费用和网络。核对后由你本人批准。
5. 等待链上确认，页面会显示新合约地址及交易链接。打开链接确认交易成功。
6. 点击 Download deployment details，保存部署记录。
7. 复制新合约地址。不要使用已有 SignalRegistry 的地址代替，它们是不同合约。

如果钱包没有测试币，先按钱包或测试网水龙头的实际要求领取；不同水龙头可能有余额或身份条件，不能保证任意账号都能立即领取。

## 6. 让所有访客看到同一门控合约

网站首次部署后没有门控地址是正常的，不影响恢复和文件核对。

完成上一步后：

1. 回到 Render 服务，进入 Environment。
2. 新增 `SIGNAL_GATE_ADDRESS`，值为新部署的 SignalGate 地址。
3. 保存并触发重新部署，等待服务恢复可用。
4. 用无痕窗口打开网站，应看到该地址已配置。网页会核对该地址的运行时代码是否匹配当前 SignalGate 编译产物。

页面的 Check and save 仅为当前浏览器保存自定义地址；要让其他访客自动使用同一地址，必须配置服务器环境变量。

门控源码或编译设置改变后，旧部署可能不再匹配新运行时代码；这时需要明确选择保留旧版本或部署新版本，不要把错误地址当成配置问题忽略。

## 7. 用两个钱包完成验收

### 钱包 A：正常使用

1. 选择 BTCUSDT 或 ETHUSDT、Buy / Sell / Hold，点击 Register on Sepolia。
2. 确认钱包交易，并等待注册成功。
3. 点击 Download ticket 保存信号凭据。它记录了原信号、提供者、时间段、唯一编号、合约及交易信息；不是钱包私钥。
4. 等待允许时间开始，再点击 Check public record 查看状态。
5. 点击 Use original signal，批准交易；确认后应显示使用成功。
6. 再次使用同一 ticket，应被拒绝。

有效期从最新链上区块时间之后两分钟开始，持续 30 分钟。注册必须在开始之前确认；若交易迟迟不确认，原请求可能失效，需要重新登记。过早或过期使用都会拒绝。

### 钱包 B：身份隔离

1. 切换到另一个钱包账号并重新连接。
2. 导入 A 的 ticket 后尝试使用，应提示提供者不一致。
3. B 可以登记自己的新信号并独立使用，不影响 A 的记录。
4. 无需连接钱包，也可以输入提供者地址和 commitment 查询公开记录。

### 修改信号

点击 Test a changed action，网页会对修改后的动作做只读合约调用。合约返回拒绝时显示相应原因，不发送交易、不消耗测试 ETH。若修改后的动作曾被独立登记，可能符合另一条承诺；页面不会预设所有修改必然失败。

## 8. 课程展示前检查

- 提前 5–10 分钟打开 Render 网址并执行一次恢复，避免首次唤醒占用讲解时间。
- 提前确认 live Sepolia 查询可用；公共 RPC 不可用时可换可信 Sepolia RPC，后端修改 `SEPOLIA_RPC_URL`，浏览器读请求可通过构建变量 `PUBLIC_SEPOLIA_RPC_URL` 指定。不要将付费私密 RPC 密钥嵌入公开前端。
- 交易演示需准备好测试币和未过期的 ticket；更适合提前保存成功及拒绝记录，现场主要展示证据。
- 确认组员可以通过自己的电脑和普通浏览器打开网址，不需要下载仓库。

## 9. 常见问题

- **Render 显示 Dockerfile 不存在：** 分支或 Root Directory 选错了。
- **服务启动后报 502：** 查看日志，确认监听 `0.0.0.0` 和 `PORT`，并查看 `/api/health`。
- **合约显示未部署：** 完成钱包部署，再设置 `SIGNAL_GATE_ADDRESS` 并重新部署服务。
- **已有合约地址却检查失败：** 确认是 Sepolia 的 SignalGate，不是旧 SignalRegistry；检查公共 RPC 和编译版本。
- **Live verification unavailable：** 当前链上查询没有成功。现有恢复结果可以仍与保存的快照一致，但不能因此标记为实时验证通过。
- **Signal window has not opened / expired：** 时间由链上区块决定，不按电脑时间；查询后等待或重新登记。
- **网页打开但没有钱包：** 恢复与核对不需要钱包；交易需要普通浏览器钱包扩展。

## 本地开发命令

```powershell
npm ci
npm run web:build
python -m web_service.server
```

打开 `http://127.0.0.1:8080`。运行测试：

```powershell
npm test
python -m unittest discover -s tests_web -v
python -m unittest discover -s tests_part2 -v
```

## 已部署网站的日常使用

网站操作请参阅[简体中文操作手册](platform-user-guide.zh-CN.md)或[English user guide](platform-user-guide.md)。当前共享 SignalGate 地址为 `0xc800ee983E46421039F2701c9edF0Bb0627F1036`；普通访客无需填写地址，也无需重新部署合约。网页会单独显示地址已提供、链上代码检查通过或检查失败。`Advanced setup` 中的自定义地址只影响当前浏览器；`Use site default` 恢复站点默认，但保留已保存的 ticket。部署记录与本地测试不等于公网双钱包流程已经验收。
