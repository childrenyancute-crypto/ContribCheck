// Offline tour fixtures for the local product walkthrough.
//
// Every value is produced through the same model API used by the application.
// Names, addresses and paper details are fictional example data. This module
// never starts a server and never performs network I/O.
import { makeModel } from '../web/model.mjs';
import * as engine from '../_build/js/debug/build/cli/cli.js';

const model = makeModel(engine);

const byName = (project, given, family) => project.authors.find(
  author => author.given === given && author.family === family,
);

const orderOf = (project, names) => names.map(([given, family]) => {
  const author = byName(project, given, family);
  if (!author) throw new Error(`演示作者不存在：${given} ${family}`);
  return author.id;
});

const sameProfileReceipt = (project, author, { order, credit, note = '' }) => {
  const request = model.invite(project, author.id);
  return {
    type: 'cc.receipt',
    project: project.id,
    id: author.id,
    rid: model.uid(),
    previous: request.previous,
    orderVersion: request.orderVersion,
    creditVersion: request.creditVersion,
    order,
    credit,
    note,
    profile: request.profile,
  };
};

const initial = model.sample();
const collect = model.update(initial, { op: 'collect' });
const rui = byName(collect, 'Rui', 'Chen');
const mei = byName(collect, 'Mei', 'Lin');
const alex = byName(collect, 'Alex', 'Wu');

// The anonymous request contains only public byline data. Reordering its
// authors is what the co-author does in the sorting proposal page.
const ruiFirstIds = orderOf(collect, [
  ['Rui', 'Chen'],
  ['Mei', 'Lin'],
  ['Alex', 'Wu'],
]);
const proposal = model.invite(collect, rui.id, true);

// Import the proposal and close the round. The project is now waiting for the
// person responsible for the manuscript to choose one grouped proposal.
const withProposal = model.update(collect, {
  op: 'ballot',
  ballot: {
    type: 'cc.proposal',
    project: collect.id,
    nonce: model.uid(),
    round: collect.round,
    ids: ruiFirstIds,
  },
});
const choose = model.update(withProposal, { op: 'close' });
const review = model.update(choose, { op: 'choose', ids: choose.proposals[0] });

// This is the private, offline confirmation page for Mei Lin. It includes
// Mei's own contact information and excludes the other authors' private data.
const invitation = model.invite(review, mei.id);

// Two authors accept the Rui-first draft. Mei accepts the contribution roles
// but asks, in a named comment, to retain first-author position.
let feedback = model.update(review, {
  op: 'receipt',
  receipt: sameProfileReceipt(review, rui, {
    order: 'yes',
    credit: 'yes',
    note: '同意当前署名与贡献声明。',
  }),
});
feedback = model.update(feedback, {
  op: 'receipt',
  receipt: sameProfileReceipt(feedback, alex, {
    order: 'yes',
    credit: 'yes',
    note: '同意当前署名与贡献声明。',
  }),
});
feedback = model.update(feedback, {
  op: 'receipt',
  receipt: sameProfileReceipt(feedback, mei, {
    order: 'no',
    credit: 'yes',
    note: '署名顺序希望保留 Mei Lin 为第一作者，以对应主要的概念设计和初稿写作工作。',
  }),
});

// The submitting author accepts the comment and restores Mei's first-author position.
// This creates a new order version, so everyone must confirm the new version.
const reordered = model.update(feedback, {
  op: 'reorder',
  ids: orderOf(feedback, [
    ['Mei', 'Lin'],
    ['Rui', 'Chen'],
    ['Alex', 'Wu'],
  ]),
});

let done = reordered;
for (const author of done.authors) {
  done = model.update(done, {
    op: 'receipt',
    receipt: sameProfileReceipt(done, author, {
      order: 'yes',
      credit: 'yes',
      note: '同意更新后的署名与贡献声明。',
    }),
  });
}

const doneStatus = model.status(done);
if (!doneStatus.unanimous || model.issues(done).length) {
  throw new Error('演示最终阶段没有达到可导出的全员确认状态');
}

export const stages = Object.freeze({
  initial,
  collect,
  proposal,
  choose,
  review,
  invitation,
  feedback,
  reordered,
  done,
});
