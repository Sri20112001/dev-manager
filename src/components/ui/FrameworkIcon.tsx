import type { Project } from "../../types";
import reactIcon from "../../assets/icons/react.svg";
import viteIcon from "../../assets/icons/vite.svg";
import nextjsIcon from "../../assets/icons/nextjs.svg";
import pythonIcon from "../../assets/icons/python.svg";
import expressIcon from "../../assets/icons/express.svg";
import jsIcon from "../../assets/icons/js.svg";
import typescriptIcon from "../../assets/icons/typescript.svg";
import html5Icon from "../../assets/icons/html-5.svg";
import cssIcon from "../../assets/icons/css.svg";
import sassIcon from "../../assets/icons/sass.svg";
import nodejsIcon from "../../assets/icons/nodejs.svg";
import flaskIcon from "../../assets/icons/flask.svg";
import djangoIcon from "../../assets/icons/django.svg";
import golangIcon from "../../assets/icons/golang.svg";
import rustIcon from "../../assets/icons/rust-programming-language.svg";
import cIcon from "../../assets/icons/c.svg";
import cppIcon from "../../assets/icons/c-plus-plus.svg";
import csharpIcon from "../../assets/icons/c-sharp-logo.svg";
import javaIcon from "../../assets/icons/java-coffee-cup-logo.svg";
import phpIcon from "../../assets/icons/php.svg";
import rubyIcon from "../../assets/icons/ruby-programming-language.svg";
import kotlinIcon from "../../assets/icons/kotlin.svg";
import swiftIcon from "../../assets/icons/swift.svg";
import dartIcon from "../../assets/icons/dart.svg";
import flutterIcon from "../../assets/icons/flutter.svg";
import angularIcon from "../../assets/icons/angularjs.svg";
import vueIcon from "../../assets/icons/vue-js.svg";
import laravelIcon from "../../assets/icons/laravel.svg";
import railsIcon from "../../assets/icons/rails.svg";
import electronIcon from "../../assets/icons/electron.svg";
import svelteIcon from "../../assets/icons/svelte.svg";
import mongodbIcon from "../../assets/icons/mongodb.svg";
import mysqlIcon from "../../assets/icons/my-sql.svg";
import postgresIcon from "../../assets/icons/postgresql.svg";
import redisIcon from "../../assets/icons/redis.svg";
import graphqlIcon from "../../assets/icons/graphql.svg";
import sqlIcon from "../../assets/icons/sql.svg";
import tailwindIcon from "../../assets/icons/tailwindcss.svg";
import bootstrapIcon from "../../assets/icons/bootstrap.svg";
import webpackIcon from "../../assets/icons/webpack.svg";
import reduxIcon from "../../assets/icons/redux.svg";
import springIcon from "../../assets/icons/spring.svg";
import denoIcon from "../../assets/icons/deno.svg";
import dockerIcon from "../../assets/icons/docker.svg";
import kubernetesIcon from "../../assets/icons/kubernetes.svg";
import gitIcon from "../../assets/icons/git.svg";
import githubIcon from "../../assets/icons/github.svg";
import gitlabIcon from "../../assets/icons/gitlab.svg";
import awsIcon from "../../assets/icons/aws.svg";
import azureIcon from "../../assets/icons/azure.svg";
import tensorflowIcon from "../../assets/icons/tensorflow.svg";
import pandasIcon from "../../assets/icons/pandas.svg";
import rIcon from "../../assets/icons/r.svg";
import linuxIcon from "../../assets/icons/linux.svg";
import ubuntuIcon from "../../assets/icons/ubuntu.svg";
import windowsIcon from "../../assets/icons/windows.svg";
import appleIcon from "../../assets/icons/apple.svg";
import markdownIcon from "../../assets/icons/markdown.svg";
import xmlIcon from "../../assets/icons/xml.svg";
import jsonIcon from "../../assets/icons/json.svg";
import wordpressIcon from "../../assets/icons/wordpress.svg";
import teradataIcon from "../../assets/icons/teradata.svg";

const FRAMEWORK_ICONS: Record<string, string> = {
  react: reactIcon,
  vite: viteIcon,
  "next.js": nextjsIcon,
  nextjs: nextjsIcon,
  cra: jsIcon,
  fastapi: pythonIcon,
  express: expressIcon,
  javascript: jsIcon,
  "javascript (es6)": jsIcon,
  typescript: typescriptIcon,
  "typescript (es6)": typescriptIcon,
  html: html5Icon,
  "html-5": html5Icon,
  html5: html5Icon,
  css: cssIcon,
  css3: cssIcon,
  sass: sassIcon,
  scss: sassIcon,
  node: nodejsIcon,
  nodejs: nodejsIcon,
  "node.js": nodejsIcon,
  flask: flaskIcon,
  django: djangoIcon,
  go: golangIcon,
  golang: golangIcon,
  rust: rustIcon,
  "rust wasm": rustIcon,
  "rust wasm (trunk)": rustIcon,
  c: cIcon,
  "c++": cppIcon,
  "c#": csharpIcon,
  csharp: csharpIcon,
  java: javaIcon,
  php: phpIcon,
  ruby: rubyIcon,
  kotlin: kotlinIcon,
  swift: swiftIcon,
  dart: dartIcon,
  flutter: flutterIcon,
  angular: angularIcon,
  vue: vueIcon,
  "vue.js": vueIcon,
  laravel: laravelIcon,
  rails: railsIcon,
  "ruby on rails": railsIcon,
  electron: electronIcon,
  svelte: svelteIcon,
  mongodb: mongodbIcon,
  mysql: mysqlIcon,
  "my-sql": mysqlIcon,
  postgresql: postgresIcon,
  postgres: postgresIcon,
  redis: redisIcon,
  graphql: graphqlIcon,
  sql: sqlIcon,
  tailwind: tailwindIcon,
  tailwindcss: tailwindIcon,
  bootstrap: bootstrapIcon,
  webpack: webpackIcon,
  redux: reduxIcon,
  spring: springIcon,
  deno: denoIcon,
  docker: dockerIcon,
  kubernetes: kubernetesIcon,
  git: gitIcon,
  github: githubIcon,
  gitlab: gitlabIcon,
  aws: awsIcon,
  azure: azureIcon,
  tensorflow: tensorflowIcon,
  pandas: pandasIcon,
  r: rIcon,
  linux: linuxIcon,
  ubuntu: ubuntuIcon,
  windows: windowsIcon,
  apple: appleIcon,
  markdown: markdownIcon,
  xml: xmlIcon,
  json: jsonIcon,
  wordpress: wordpressIcon,
  teradata: teradataIcon,
};

/** Black logos, which need inverting to show on the dark theme. */
const BLACK_ICONS = new Set([
  expressIcon, rustIcon, flaskIcon, denoIcon, ubuntuIcon, appleIcon, markdownIcon, jsonIcon, githubIcon,
]);

type Role = "server" | "client" | "neutral";

type FrameworkIconInfo = Pick<Project, "name" | "framework">;

function roleOf(project: FrameworkIconInfo): Role {
  const lower = project.name.toLowerCase();
  if (project.framework.toLowerCase() === "fastapi") return "server";
  if (/server|backend|back-end|api|service|worker|engine/.test(lower)) return "server";
  if (/client|frontend|front-end|front|web|ui|app|desktop|mobile|portal/.test(lower)) return "client";
  return "neutral";
}

const ROLE_SVG: Record<Role, string> = {
  server: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><line x1="6" y1="6" x2="6.01" y2="6"/><line x1="6" y1="18" x2="6.01" y2="18"/></svg>`,
  client: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>`,
  neutral: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
};

export default function FrameworkIcon({ project, className = "" }: { project: FrameworkIconInfo; className?: string }) {
  const framework = project.framework.toLowerCase();
  const role = roleOf(project);

  if (FRAMEWORK_ICONS[framework]) {
    return (
      <img
        src={FRAMEWORK_ICONS[framework]}
        alt={project.framework}
        title={project.framework}
        className={`shrink-0 object-contain ${BLACK_ICONS.has(FRAMEWORK_ICONS[framework]) ? "dark:invert" : ""} ${className}`}
        draggable={false}
      />
    );
  }

  const tone = role === "server" ? "text-tertiary" : role === "client" ? "text-primary" : "text-on-surface-variant";
  return (
    <span
      className={`shrink-0 inline-flex items-center justify-center [&>svg]:h-full [&>svg]:w-full ${tone} ${className}`}
      title={project.framework}
      dangerouslySetInnerHTML={{ __html: ROLE_SVG[role] }}
    />
  );
}
