export function exampleModule({ initial, args, expected }) {
  return "import {invoke} from './rule.mjs';\n" +
    'const input = JSON.parse(' + JSON.stringify(JSON.stringify({ initial, args, expected })) + ');\n' +
    'const result = invoke(input.initial, input.args);\n' +
    'console.log(JSON.stringify(result));\n' +
    'if (input.expected !== undefined && JSON.stringify(result.value) !== JSON.stringify(input.expected)) throw Error("Unexpected result");\n';
}
