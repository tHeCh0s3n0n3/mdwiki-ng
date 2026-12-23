const path = require('path');
const TerserPlugin = require('terser-webpack-plugin');
const HtmlBundlerPlugin = require('html-bundler-webpack-plugin');

const PATHS = {
  src: path.join(__dirname, 'src'),
  img: path.join(__dirname, 'src/img'),
  styles: path.join(__dirname, 'src/css'),
  build: path.join(__dirname, 'build'),
  dist: path.join(__dirname, 'dist'),
};

module.exports = {
  //mode: 'development',
  mode: 'production',
  output: {
    path: PATHS.dist,
  },
  plugins: [
    new HtmlBundlerPlugin({
      entry: {
        index: {
          import: path.join(PATHS.src, 'index.tt.html'),
          data: {
            title: 'MDWiki-ng',
          },
        },
      },
      js: {
        inline: true,
      },
      css: {
        inline: true,
      },
      sources: [
        {
          tag: 'link',
          attributes: ['href'],
          filter: ({ value }) => value !== 'favicon.ico' && value !== 'main.css',
        },
      ],
      minify: {
        collapseWhitespace: true,
        keepClosingSlash: true,
        removeComments: true,
      },
    }),
  ],
  module: {
    rules: [
      {
        test: /\.js$/,
        exclude: /(node_modules|bower_components)/,
      },
      {
        test: /\.css$/,
        use: [
          {
            loader: 'css-loader',
            options: {
              importLoaders: 2,
              sourceMap: true,
            }
          }
        ],
      },
      {
        test: /\.(jpe?g|svg|gif|png|eot|woff2?|otf|ttf)$/,
        type: 'asset/inline',
      },
    ],
  },
  optimization: {
    minimize: true,
    minimizer: [
      new TerserPlugin({
        extractComments: false,
        parallel: true,
      }),
    ],
  },
};