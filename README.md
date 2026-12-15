<p align="center">
  <a href="https://addr.option.red/">
    <img src="public/logo.jpg" alt="addr logo" width="128" />
  </a>
</p>

<h1 align="center">addr</h1>

<p align="center">
  <b>一条能复制的美国测试地址，也给 Agent 一条 curl</b>
  <br />
  默认俄勒冈。打开网页拿走姓名、街道和 ZIP。Agent 不看页面，直接要纯文本。
</p>

<p align="center">
  <a href="https://addr.option.red/"><img src="https://img.shields.io/badge/Website-addr.option.red-1C1917?style=for-the-badge" alt="Website" /></a>
  <a href="https://github.com/riba2534/addr_gen/actions/workflows/deploy.yml"><img src="https://img.shields.io/github/actions/workflow/status/riba2534/addr_gen/deploy.yml?branch=main&style=for-the-badge&label=Deploy" alt="Deploy" /></a>
  <a href="https://workers.cloudflare.com/"><img src="https://img.shields.io/badge/Cloudflare-Workers-F38020?style=for-the-badge&logo=cloudflare&logoColor=white" alt="Cloudflare Workers" /></a>
  <a href="https://github.com/riba2534/addr_gen/stargazers"><img src="https://img.shields.io/github/stars/riba2534/addr_gen?style=for-the-badge&color=f5a623" alt="GitHub Stars" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-0F766E?style=for-the-badge" alt="MIT License" /></a>
</p>

<p align="center">
  <a href="#addr-是什么">介绍</a> ·
  <a href="#功能总览">功能</a> ·
  <a href="#给-agent-用">给 Agent</a> ·
  <a href="#数据从哪来">数据</a> ·
  <a href="#本地跑起来">本地</a> ·
  <a href="#部署">部署</a> ·
  <a href="#常见问题">常见问题</a>
</p>

<p align="center">
  <a href="https://addr.option.red/"><strong>打开 addr.option.red</strong></a>
</p>

---

## addr 是什么

addr 生成一条美国地址，给人和 Agent 用同一种结果。默认州是俄勒冈，页面上可以换成另外 49 个州或华盛顿特区。

网页上是州、姓名、地址、ZIP。每行一个复制按钮，也可以一次复制全部。Agent 不需要打开页面，一条 `curl` 拿到纯文本。不传 `state` 就是俄勒冈。带上同一个 `seed`，两边得到的是同一条。

城市和 ZIP 来自 GeoNames，街道名来自美国人口普查局 TIGER/Line。门牌是当场随机的，不从地址库里抄某一户。每个 ZIP 最多保留 48 个街道名。

### 为什么是这样

- **复制是主操作** — 生成出来就是为了拿走，不做成一张需要点开详情的卡片。
- **Agent 不用猜格式** — 默认 `text/plain`，四行固定：姓名、街道、`城市, OR ZIP`、`United States`。要字段再要 JSON。
- **不登录** — 没有 cookie，没有会话。`llms.txt` 写清了怎么调用。
- **ZIP 和城市是配套的** — 先选定一个真实 ZIP，再从该 ZIP 的街道名里抽一条。不会出现城市和邮编各抽各的。
- **push 即上线** — `main` 上的测试通过后，GitHub Actions 用 Wrangler 部署到 Cloudflare。

## 功能总览

| | |
|---|---|
| **网页** | 姓名、地址、ZIP 分行复制；复制全部；换一条；种子显示在下面，同一条可以再要一次 |
| **纯文本接口** | `GET /api/address`，不登录。`state` 默认 `OR`，也可写 `CA` 这类两位代码。可选 `city`、`seed` |
| **JSON** | 请求头 `Accept: application/json`，或 `?format=json`。字段：`name` `street` `city` `state` `zip` `country` `seed` |
| **发现文档** | [`/llms.txt`](https://addr.option.red/llms.txt)、[`/api`](https://addr.option.red/api) 和 [`/data/index.json`](https://addr.option.red/data/index.json) |
| **范围** | 50 个州和华盛顿特区，约 3.5 万个 ZIP。每个 ZIP 最多 48 条街道名。没有街道的 ZIP 不会出现 |

## 给 Agent 用

把下面两行丢给 Agent 就够了。说明在 https://addr.option.red/llms.txt 。

```bash
curl https://addr.option.red/api/address
curl "https://addr.option.red/api/address?state=CA&city=San%20Jose&seed=demo"
curl -H "Accept: application/json" https://addr.option.red/api/address
```

纯文本是这样：

```text
Michelle Moreno
4356 SE 125th Ct
Portland, OR 97233
United States
```

响应头 `X-Seed` 是这次用的种子。不传 `seed` 时每次不同，把返回的种子带回去就能复现。

| 情况 | 状态 | 正文 |
|---|---|---|
| 正常 | 200 | 四行地址 |
| 没有这个州 | 400 | `unknown state` |
| 没有这个城市 | 404 | `unknown city` |
| 不是 GET | 405 | `method not allowed` |

## 数据从哪来

| 数据 | 来源 | 许可 |
|---|---|---|
| 城市、ZIP | [GeoNames](https://www.geonames.org/) 美国邮编 | CC BY 4.0，使用时保留署名 |
| 街道名 | 美国人口普查局 TIGER/Line 道路边 | 不受版权保护，署名普查局。产品名不用 TIGER |
| 门牌 | 请求时随机，范围 100–9999 | 代码生成，不是某一户的门牌 |
| 姓名 | 仓库里的常见美国人名表 | 随代码，MIT |

重新生成 `public/data/or.json`：

```bash
python3 scripts/build_states.py \
  --geonames /path/to/US.zip \
  --counties /path/to/national_county2020.txt \
  --out public/data
```

脚本只保留路名和五位 ZIP，不读门牌区间。

## 本地跑起来

需要 Node.js 22。

```bash
npm ci
npm test
npx wrangler dev
```

打开终端里打印的本地地址。`npm test` 覆盖同一种子稳定、城市过滤，以及数据包里每条 ZIP 都有街道。

## 部署

推到 `main` 会跑 [Deploy](https://github.com/riba2534/addr_gen/actions/workflows/deploy.yml)：先测试，再 `wrangler deploy`。自定义域名是 `addr.option.red`。

仓库 Secrets：

| 名字 | 用途 |
|---|---|
| `CLOUDFLARE_API_TOKEN` | 部署这个 Worker，并写 `option.red` 上 `addr` 这条域名 |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare 账号 |

令牌不要写进仓库。本地调试用环境变量，不要提交 `.dev.vars`。

## 常见问题

**这是真实可收信的地址吗？**
不是。街道和 ZIP 是公开数据里真实存在的搭配，门牌是随机数。拿去填表做格式测试可以，不要当成能收件或能免税的地址。

**为什么默认是俄勒冈？**
俄勒冈没有州销售税，打开页面和什么参数都不传的接口都先给俄勒冈。其他州要在页面上选，或者给接口加上 `state=CA` 这样的参数。

**页面上的「地址」和接口正文为什么不完全一样？**
页面把街道、城市、州放在同一行，方便整段复制。接口是四行纯文本，给 Agent 按行读。复制全部和接口正文是同一份。
