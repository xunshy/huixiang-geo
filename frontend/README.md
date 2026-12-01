This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## 发布 GitHub Pages

站点使用 `gh-pages` 分支根目录发布。构建时打开示例模式：

```powershell
$env:NEXT_PUBLIC_PAGES_EXPORT = '1'
npm run build
```

构建结果位于 `out/`。将其中的内容和空的 `.nojekyll` 文件发布到 `gh-pages` 分支根目录。默认路径为 `/huixiang-geo`，部署到其他子路径时可设置 `NEXT_PUBLIC_PAGES_BASE_PATH`。

Pages 导出提供检测、报告和方案的示例流程。真实检测、PDF 导出和预约入库由 FastAPI 服务提供。Pages 构建会关闭 API 连接。

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
