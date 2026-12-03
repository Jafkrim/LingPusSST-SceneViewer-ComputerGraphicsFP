// asks every registered guard. A guard returns false or a reason string to veto; a throwing guard vetoes too.
export async function guardAsk(guards, info) {
  for (const guard of [...guards]) {
    let answer;
    try {
      answer = await guard(info);
    } catch (error) {
      return { allow: false, reason: `a guard failed: ${error.message}` };
    }

    if (answer === false)           return { allow: false, reason: 'blocked by a guard' };
    if (typeof answer === 'string') return { allow: false, reason: answer };
  }
  return { allow: true };
}
