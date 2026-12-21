/**
 * The parsed-expression tree, as `parse` returns it and `evaluateAst` reads
 * it: the node shapes the parser (jsep) produces, written out here so that
 * the published types do not import jsep's own. Those do not compile in a
 * project that checks its libraries (`skipLibCheck: false`), which then got
 * errors from this package. The shapes match jsep's, so its output is one of
 * these as it stands.
 */

/** What a node's properties may hold besides other nodes. */
export type ExpressionValue = string | number | boolean | RegExp | null | undefined | object;

/** Any node; `type` says which. */
export interface Expression {
  type: string;
  [key: string]: ExpressionValue | Expression | Array<ExpressionValue | Expression>;
}

export interface Literal extends Expression {
  type: 'Literal';
  value: boolean | number | string | RegExp | null;
  raw: string;
}

export interface Identifier extends Expression {
  type: 'Identifier';
  name: string;
}

/** `a.b`, `a[b]` and `a?.b`. */
export interface MemberExpression extends Expression {
  type: 'MemberExpression';
  computed: boolean;
  object: Expression;
  property: Expression;
  optional?: boolean;
}

export interface CallExpression extends Expression {
  type: 'CallExpression';
  arguments: Expression[];
  callee: Expression;
}

export interface UnaryExpression extends Expression {
  type: 'UnaryExpression';
  operator: string;
  argument: Expression;
  prefix: boolean;
}

/** Arithmetic and comparisons, and `&&`, `||` and `??`, which the parser does not set apart. */
export interface BinaryExpression extends Expression {
  type: 'BinaryExpression';
  operator: string;
  left: Expression;
  right: Expression;
}

export interface ConditionalExpression extends Expression {
  type: 'ConditionalExpression';
  test: Expression;
  consequent: Expression;
  alternate: Expression;
}

export interface ArrayExpression extends Expression {
  type: 'ArrayExpression';
  /** `null` for a hole, as in `[1, , 3]`. */
  elements: Array<null | Expression>;
}
