/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: true },
  webpack: (config, { isServer, webpack }) => {
    if (!isServer) {
      // pptxgenjs references Node-only modules it never uses in the browser
      config.plugins.push(new webpack.NormalModuleReplacementPlugin(/^node:/, (res) => { res.request = res.request.replace(/^node:/, '') }))
      config.resolve.fallback = { ...config.resolve.fallback, fs: false, https: false, http: false, path: false, os: false, stream: false, zlib: false }
    }
    return config
  },
}

module.exports = nextConfig
