# addr_gen

俄勒冈测试地址。页面在 [addr.option.red](https://addr.option.red/)，给 Agent 的接口返回纯文本。

```bash
curl https://addr.option.red/api/address
curl "https://addr.option.red/api/address?city=Portland&seed=demo"
curl -H "Accept: application/json" https://addr.option.red/api/address
```

门牌是随机数，不保证可以投递。首期只有俄勒冈。

街道名来自美国人口普查局 TIGER/Line。城市和 ZIP 来自 [GeoNames](https://www.geonames.org/)（CC BY 4.0）。重新生成数据包：

```bash
python3 scripts/build_or.py \
  --geonames /path/to/US.zip \
  --tiger /path/to/edges \
  --out public/data/or.json
```

推送到 `main` 后，GitHub Actions 用 Wrangler 部署到 Cloudflare。Secrets：`CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`。
