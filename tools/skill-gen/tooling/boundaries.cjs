// Static dependency policy for the maintained runtime modules, not a sandbox.
module.exports = {
  meta: {
    type: 'problem',
    schema: [{ type: 'array', items: { type: 'string' }, uniqueItems: true }],
    messages: {
      forbidden: 'Dependency is outside this module boundary: {{name}}.',
      dynamic: 'Dynamic dependency loading is not allowed in this module.',
    },
  },
  create(context) {
    const allowed = new Set(context.options[0] || []);

    function check(node, source) {
      if (!source || source.type !== 'Literal' || typeof source.value !== 'string') {
        context.report({ node, messageId: 'dynamic' });
      } else if (!allowed.has(source.value)) {
        context.report({ node, messageId: 'forbidden', data: { name: source.value } });
      }
    }

    return {
      ImportDeclaration(node) { check(node, node.source); },
      ExportNamedDeclaration(node) { if (node.source) check(node, node.source); },
      ExportAllDeclaration(node) { check(node, node.source); },
      ImportExpression(node) { context.report({ node, messageId: 'dynamic' }); },
      CallExpression(node) {
        const callee = node.callee;
        if (callee.type === 'Identifier' && callee.name === 'require') {
          check(node, node.arguments[0]);
        } else if (callee.type === 'MemberExpression' &&
          callee.object.type === 'Identifier' &&
          ['require', 'module'].includes(callee.object.name)) {
          context.report({ node, messageId: 'dynamic' });
        }
      },
    };
  },
};
