#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDataDir, getPaths } from '../core/paths.mjs';

const PLUGIN_NAME = 'agy-soul';
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');

const RUNTIME_ENTRIES = [
  'plugin.json',
  'hooks.json',
  'assets',
  'core',
  'hooks',
  'sidecars',
  'skills',
  'scripts',
  'README.md',
];

function getDefaultPluginsDir() {
  return path.join(os.homedir(), '.gemini', 'config', 'plugins');
}

function printHelp() {
  console.log(`agy-soul 本地插件安装与管理工具

用法:
  node scripts/install.mjs [模式] [选项]

模式 (互斥，默认 --link):
  --link                 以符号链接方式安装到 <pluginsDir>/${PLUGIN_NAME}（开发推荐，即时生效）
  --copy                 拷贝运行时插件文件到 <pluginsDir>/${PLUGIN_NAME}
  --uninstall            仅卸载 <pluginsDir>/${PLUGIN_NAME}（绝不删除用户数据目录）
  --status               查看当前插件安装状态与用户数据目录状态

选项:
  --plugins-dir <path>   指定插件根目录（默认: ~/.gemini/config/plugins）
  --force, -f            允许覆盖或移除非 ${PLUGIN_NAME} 的已有目录/文件
  --help, -h             显示本帮助信息

示例:
  node scripts/install.mjs --link
  node scripts/install.mjs --copy --plugins-dir /tmp/test-plugins
  node scripts/install.mjs --status
  node scripts/install.mjs --uninstall`);
}

function parseArgs(argv) {
  const result = {
    action: null,
    pluginsDir: getDefaultPluginsDir(),
    force: false,
    help: false,
  };

  const setAction = (name) => {
    if (result.action && result.action !== name) {
      throw new Error(`参数冲突：不能同时指定 --${result.action} 与 --${name}`);
    }
    result.action = name;
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      result.help = true;
    } else if (arg === '--link') {
      setAction('link');
    } else if (arg === '--copy') {
      setAction('copy');
    } else if (arg === '--uninstall') {
      setAction('uninstall');
    } else if (arg === '--status') {
      setAction('status');
    } else if (arg === '--force' || arg === '-f') {
      result.force = true;
    } else if (arg === '--plugins-dir') {
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) {
        throw new Error('--plugins-dir 缺少路径参数');
      }
      result.pluginsDir = path.resolve(next);
      i += 1;
    } else if (arg.startsWith('--plugins-dir=')) {
      const value = arg.slice('--plugins-dir='.length).trim();
      if (!value) {
        throw new Error('--plugins-dir 缺少路径参数');
      }
      result.pluginsDir = path.resolve(value);
    } else {
      throw new Error(`未知参数: ${arg}（使用 --help 查看用法）`);
    }
  }

  if (!result.action) {
    result.action = 'link';
  }
  return result;
}

function safeLstat(targetPath) {
  try {
    return fs.lstatSync(targetPath);
  } catch (err) {
    if (err && err.code === 'ENOENT') return null;
    throw err;
  }
}

function isAgySoulPluginDir(dirPath) {
  try {
    const manifestPath = path.join(dirPath, 'plugin.json');
    if (!fs.existsSync(manifestPath)) return false;
    const raw = fs.readFileSync(manifestPath, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && parsed.name === PLUGIN_NAME;
  } catch {
    return false;
  }
}

function inspectInstall(targetPath) {
  const st = safeLstat(targetPath);
  if (!st) {
    return { state: 'not-installed', targetPath, linkTarget: null, resolvedTarget: null, pointsToRepo: false };
  }
  if (st.isSymbolicLink()) {
    const linkTarget = fs.readlinkSync(targetPath);
    const resolvedTarget = path.resolve(path.dirname(targetPath), linkTarget);
    const exists = fs.existsSync(targetPath);
    let pointsToRepo = resolvedTarget === REPO_ROOT;
    if (!pointsToRepo && exists) {
      try {
        pointsToRepo = fs.realpathSync(targetPath) === fs.realpathSync(REPO_ROOT);
      } catch {
        pointsToRepo = false;
      }
    }
    return {
      state: exists ? 'symlink' : 'broken-symlink',
      targetPath,
      linkTarget,
      resolvedTarget,
      pointsToRepo,
    };
  }
  if (st.isDirectory()) {
    return {
      state: isAgySoulPluginDir(targetPath) ? 'copy' : 'unrelated-dir',
      targetPath,
      linkTarget: null,
      resolvedTarget: targetPath,
      pointsToRepo: false,
    };
  }
  return {
    state: 'unrelated-file',
    targetPath,
    linkTarget: null,
    resolvedTarget: targetPath,
    pointsToRepo: false,
  };
}

function countMarkdownFiles(dirPath) {
  try {
    if (!fs.existsSync(dirPath)) return 0;
    return fs.readdirSync(dirPath).filter((name) => name.endsWith('.md')).length;
  } catch {
    return 0;
  }
}

function assertNotSourceRepo(targetPath) {
  const resolvedTarget = path.resolve(targetPath);
  if (resolvedTarget === REPO_ROOT) {
    throw new Error(`安全保护：目标路径与插件源码仓库相同（${REPO_ROOT}），拒绝修改。`);
  }
}

function runLink(targetPath, force) {
  assertNotSourceRepo(targetPath);
  const pluginsDir = path.dirname(targetPath);
  fs.mkdirSync(pluginsDir, { recursive: true });

  const info = inspectInstall(targetPath);
  if (info.state === 'symlink' || info.state === 'broken-symlink') {
    fs.unlinkSync(targetPath);
  } else if (info.state !== 'not-installed') {
    if (!force) {
      throw new Error(
        `目标路径已存在非符号链接条目 (${info.state}): ${targetPath}\n` +
          `为防止误删无关内容，已取消操作；如确认覆盖请追加 --force。`
      );
    }
    fs.rmSync(targetPath, { recursive: true, force: true });
  }

  fs.symlinkSync(REPO_ROOT, targetPath, 'dir');
  console.log(`[agy-soul] 已创建符号链接安装:`);
  console.log(`  安装路径: ${targetPath}`);
  console.log(`  指向源码: ${REPO_ROOT}`);
  console.log(`  用户数据: ${getDataDir()}`);
  console.log(`  校验命令: agy plugin validate "${targetPath}" --strict --json`);
}

function runCopy(targetPath, force) {
  assertNotSourceRepo(targetPath);
  const manifestSrc = path.join(REPO_ROOT, 'plugin.json');
  if (!fs.existsSync(manifestSrc)) {
    throw new Error(`插件源码缺少 plugin.json: ${manifestSrc}`);
  }

  const pluginsDir = path.dirname(targetPath);
  fs.mkdirSync(pluginsDir, { recursive: true });

  const info = inspectInstall(targetPath);
  if (info.state === 'unrelated-dir' || info.state === 'unrelated-file') {
    if (!force) {
      throw new Error(
        `目标路径已存在非 ${PLUGIN_NAME} 条目 (${info.state}): ${targetPath}\n` +
          `为防止误删无关内容，已取消操作；如确认覆盖请追加 --force。`
      );
    }
  }

  const stageDir = path.join(pluginsDir, `.${PLUGIN_NAME}.staging-${process.pid}-${Date.now()}`);
  const copied = [];
  const skipped = [];

  try {
    fs.mkdirSync(stageDir, { recursive: true });
    for (const rel of RUNTIME_ENTRIES) {
      const src = path.join(REPO_ROOT, rel);
      if (!fs.existsSync(src)) {
        skipped.push(rel);
        continue;
      }
      const dest = path.join(stageDir, rel);
      fs.cpSync(src, dest, { recursive: true, dereference: true });
      copied.push(rel);
    }

    if (info.state === 'symlink' || info.state === 'broken-symlink') {
      fs.unlinkSync(targetPath);
    } else if (info.state !== 'not-installed') {
      fs.rmSync(targetPath, { recursive: true, force: true });
    }

    fs.renameSync(stageDir, targetPath);
  } catch (err) {
    fs.rmSync(stageDir, { recursive: true, force: true });
    throw err;
  }

  console.log(`[agy-soul] 已完成拷贝安装:`);
  console.log(`  安装路径: ${targetPath}`);
  console.log(`  已拷贝项: ${copied.join(', ')}`);
  if (skipped.length > 0) {
    console.log(`  跳过未就绪项: ${skipped.join(', ')}`);
  }
  console.log(`  用户数据: ${getDataDir()}`);
  console.log(`  校验命令: agy plugin validate "${targetPath}" --strict --json`);
}

function runUninstall(targetPath, force) {
  assertNotSourceRepo(targetPath);
  const dataDir = getDataDir();
  const info = inspectInstall(targetPath);

  if (info.state === 'not-installed') {
    console.log(`[agy-soul] 未在 ${targetPath} 检测到已安装的插件，无需卸载。`);
    console.log(`[agy-soul] 用户数据目录保持原样、绝未触碰: ${dataDir}`);
    return;
  }

  if (info.state === 'symlink' || info.state === 'broken-symlink') {
    fs.unlinkSync(targetPath);
    console.log(`[agy-soul] 已移除插件符号链接: ${targetPath}`);
  } else if (info.state === 'copy' || force) {
    fs.rmSync(targetPath, { recursive: true, force: true });
    console.log(`[agy-soul] 已移除插件目录: ${targetPath}`);
  } else {
    throw new Error(
      `目标路径不是已识别的 ${PLUGIN_NAME} 插件目录 (${info.state}): ${targetPath}\n` +
        `为防止误删无关内容，已拒绝删除；如确认移除请追加 --force。`
    );
  }

  console.log(`[agy-soul] 你的个人数据（角色卡、用户卡、关系备注与记忆）完整保留，未被删除: ${dataDir}`);
}

function runStatus(targetPath) {
  const info = inspectInstall(targetPath);
  const paths = getPaths();
  const dataExists = fs.existsSync(paths.dataDir);
  const envOverride = Boolean(process.env.AGY_SOUL_DATA_DIR && process.env.AGY_SOUL_DATA_DIR.trim());

  console.log(`[agy-soul] 安装状态报告`);
  console.log(`  源码目录: ${REPO_ROOT}`);
  console.log(`  安装路径: ${info.targetPath}`);
  console.log(`  安装状态: ${info.state}`);
  if (info.linkTarget !== null) {
    console.log(`  链接目标: ${info.linkTarget} -> ${info.resolvedTarget}${info.pointsToRepo ? ' (当前仓库)' : ''}`);
  }
  console.log(`  用户数据目录: ${paths.dataDir}${envOverride ? ' (来自 AGY_SOUL_DATA_DIR)' : ''}`);
  if (dataExists) {
    const chars = countMarkdownFiles(paths.charactersDir);
    const users = countMarkdownFiles(paths.usersDir);
    const pairs = countMarkdownFiles(paths.pairsDir);
    console.log(`  数据目录状态: 已存在（角色卡 ${chars} 张，用户卡 ${users} 张，关系备注 ${pairs} 份）`);
  } else {
    console.log(`  数据目录状态: 尚未初始化（首次打开 Soul Studio 或触发 Hook 时自动创建并播种示例卡）`);
  }
  const validateTarget = info.state === 'symlink' || info.state === 'copy' ? targetPath : REPO_ROOT;
  console.log(`  校验建议: agy plugin validate "${validateTarget}" --strict --json`);
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  const targetPath = path.join(opts.pluginsDir, PLUGIN_NAME);
  if (opts.action === 'link') {
    runLink(targetPath, opts.force);
  } else if (opts.action === 'copy') {
    runCopy(targetPath, opts.force);
  } else if (opts.action === 'uninstall') {
    runUninstall(targetPath, opts.force);
  } else if (opts.action === 'status') {
    runStatus(targetPath);
  }
}

try {
  main();
} catch (err) {
  console.error(`[agy-soul] 错误: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
