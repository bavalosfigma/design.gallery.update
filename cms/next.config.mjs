import { withPayload } from '@payloadcms/next/withPayload'

const nextConfig = {
  devIndicators: false,
  output: 'standalone',
  outputFileTracingRoot: import.meta.dirname,
  outputFileTracingIncludes: {
    '/*': ['./node_modules/strtok3/lib/**/*.js'],
    '/': ['./public/index.html'],
  },
  images: {
    loader: 'custom',
    loaderFile: './figma-image-loader.ts',
    localPatterns: [{ pathname: '/api/media/file/**' }],
  },
}

export default withPayload(nextConfig, { devBundleServerPackages: false })
