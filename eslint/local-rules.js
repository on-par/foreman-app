import { basename, dirname, resolve } from "node:path";

const stripExtension = (path) => path.replace(/\.[cm]?[jt]sx?$/, "");
const stripTestSuffix = (path) => path.replace(/\.(test|spec)$/, "");
const isRelative = (source) => /^\.\.?(\/|$)/.test(source);

/** The absolute module path a relative import points at. */
function modulePath(fromFile, source) {
  return stripExtension(resolve(dirname(fromFile), source)).replace(
    /\/index$/,
    "",
  );
}

/** The leftmost identifier of a chain such as `it.each(rows)` or `vi.mock`. */
function rootName(node) {
  if (node.type === "MemberExpression") return rootName(node.object);
  if (node.type === "CallExpression") return rootName(node.callee);
  return node.type === "Identifier" ? node.name : undefined;
}

const isFunction = (node) =>
  node.type === "ArrowFunctionExpression" || node.type === "FunctionExpression";

const isTestCall = (node) =>
  ["it", "test"].includes(rootName(node.callee)) &&
  node.arguments.some(isFunction);

function isConstant(node) {
  switch (node?.type) {
    case "Literal":
      return true;
    case "TemplateLiteral":
      return node.expressions.every(isConstant);
    case "UnaryExpression":
      return isConstant(node.argument);
    case "BinaryExpression":
    case "LogicalExpression":
      return isConstant(node.left) && isConstant(node.right);
    case "Identifier":
      return ["undefined", "NaN", "Infinity"].includes(node.name);
    default:
      return false;
  }
}

const noConstantAssertion = {
  meta: {
    type: "problem",
    schema: [],
    messages: { constant: "This asserts a constant, so it can never fail." },
  },
  create: (context) => ({
    CallExpression(node) {
      const isExpect =
        node.callee.type === "Identifier"
          ? node.callee.name === "expect"
          : node.callee.type === "MemberExpression" &&
            node.callee.object.type === "Identifier" &&
            node.callee.object.name === "expect" &&
            node.callee.property.name === "soft";
      if (isExpect && isConstant(node.arguments[0])) {
        context.report({ node, messageId: "constant" });
      }
    },
  }),
};

const noSnapshotOnlyTest = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      snapshotOnly: "Assert behaviour. A snapshot alone is not a test.",
    },
  },
  create(context) {
    const tests = [];
    return {
      CallExpression(node) {
        if (isTestCall(node)) {
          tests.push({ node, snapshots: 0, others: 0 });
          return;
        }
        const current = tests.at(-1);
        if (
          current &&
          node.callee.type === "MemberExpression" &&
          rootName(node.callee) === "expect" &&
          node.callee.object.type !== "Identifier"
        ) {
          const matcher = node.callee.property.name ?? "";
          current[/Snapshot$/.test(matcher) ? "snapshots" : "others"] += 1;
        }
      },
      "CallExpression:exit"(node) {
        if (tests.at(-1)?.node !== node) return;
        const { snapshots, others } = tests.pop();
        if (snapshots > 0 && others === 0) {
          context.report({ node, messageId: "snapshotOnly" });
        }
      },
    };
  },
};

/**
 * The subject of `foo.test.ts` is `./foo`, or the only relative module the
 * test imports.
 */
const noMockSubject = {
  meta: {
    type: "problem",
    schema: [],
    messages: { subject: "Do not mock the module under test." },
  },
  create(context) {
    const file = context.filename;
    const imports = new Set();
    const mocks = [];
    return {
      ImportDeclaration(node) {
        if (isRelative(node.source.value)) {
          imports.add(modulePath(file, node.source.value));
        }
      },
      CallExpression(node) {
        if (
          node.callee.type !== "MemberExpression" ||
          rootName(node.callee) !== "vi" ||
          !["mock", "doMock"].includes(node.callee.property.name)
        ) {
          return;
        }
        const [target] = node.arguments;
        const source =
          target?.type === "ImportExpression" ? target.source : target;
        if (typeof source?.value === "string" && isRelative(source.value)) {
          mocks.push({ node, path: modulePath(file, source.value) });
        }
      },
      "Program:exit"() {
        const testPath = stripTestSuffix(stripExtension(file));
        const named =
          basename(testPath) === "index" ? dirname(testPath) : testPath;
        for (const { node, path } of mocks) {
          if (path === named || (imports.size === 1 && imports.has(path))) {
            context.report({ node, messageId: "subject" });
          }
        }
      },
    };
  },
};

export default {
  rules: {
    "no-constant-assertion": noConstantAssertion,
    "no-mock-subject": noMockSubject,
    "no-snapshot-only-test": noSnapshotOnlyTest,
  },
};
