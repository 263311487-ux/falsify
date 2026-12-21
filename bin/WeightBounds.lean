-- Compare one channel with the reference channel of smallest change.
-- The excess z earns at least its share floor p/q of the total weight W.
private theorem boundStep (p q W w a b c d z : Nat)
    (floor : p * W ≤ q * w) (gap : a + d + z = b + c) :
    q * (w * a) + w * (q * d) + W * (p * z) ≤ q * (w * b) + w * (q * c) := by
  have assoc (x y t : Nat) : x * y * t = x * (y * t) := by
    induction t with
    | zero => rfl
    | succ t ih => rw [Nat.mul_succ, Nat.mul_succ, Nat.mul_add, ih]
  have swap (x y t : Nat) : x * (y * t) = y * (x * t) := by
    rw [← assoc, Nat.mul_comm x y, assoc]
  have excess := Nat.mul_le_mul_right z floor
  rw [assoc, assoc, swap p W, swap q w] at excess
  rw [swap q w a, swap q w b, ← Nat.mul_add, ← Nat.mul_add,
      ← Nat.mul_add, ← Nat.mul_add, ← gap, Nat.mul_add q (a + d), Nat.mul_add w]
  exact Nat.add_le_add_left excess _

-- Combine two disjoint blocks using the same reference and share floor.
private theorem boundJoin (p q W c d u v a b e f z t : Nat)
    (ha : q * a + u * (q * d) + W * (p * z) ≤ q * b + u * (q * c))
    (hb : q * e + v * (q * d) + W * (p * t) ≤ q * f + v * (q * c)) :
    q * (a + e) + (u + v) * (q * d) + W * (p * (z + t)) ≤
      q * (b + f) + (u + v) * (q * c) := by
  have expand (x y k : Nat) : (x + y) * k = x * k + y * k := by
    rw [Nat.mul_comm, Nat.mul_add, Nat.mul_comm k x, Nat.mul_comm k y]
  have pair (i j k l : Nat) : (i + j) + (k + l) = (i + k) + (j + l) := by
    rw [Nat.add_assoc, Nat.add_left_comm j k, ← Nat.add_assoc]
  rw [expand, expand, Nat.mul_add q, Nat.mul_add q, Nat.mul_add p, Nat.mul_add W,
      pair (q * a), pair (q * b), pair]
  exact Nat.add_le_add ha hb

-- The minimum is attained by putting the remaining weight on a channel
-- with the smallest change. E and F are the old and new vertex numerators.
private theorem boundFinish (p q W c d a b z E F : Nat)
    (h : q * a + W * (q * d) + W * (p * z) ≤ q * b + W * (q * c))
    (vertex : q * d + p * z + E = q * c + F) :
    q * a + W * F ≤ q * b + W * E := by
  have shifted := Nat.add_le_add_right h (W * E)
  rw [Nat.add_assoc (q * a), ← Nat.mul_add, Nat.add_assoc (q * a), ← Nat.mul_add,
      vertex, Nat.mul_add, ← Nat.add_assoc, Nat.add_right_comm (q * a),
      Nat.add_right_comm (q * b)] at shifted
  exact Nat.le_of_not_lt fun rev =>
    Nat.not_le_of_gt (Nat.add_lt_add_right rev (W * (q * c))) shifted

private theorem boundStrict (q W a b E F : Nat)
    (h : q * a + W * F ≤ q * b + W * E) (vertex : E < F) (hw : 0 < W) : a < b := by
  have pos := Nat.mul_lt_mul_of_pos_left vertex hw
  have cmp := Nat.lt_of_lt_of_le (Nat.add_lt_add_left pos (q * a)) h
  have lt := Nat.lt_of_add_lt_add_right cmp
  exact Nat.lt_of_not_ge fun rev => Nat.not_le_of_gt lt (Nat.mul_le_mul_left q rev)

private theorem boundEqual (q W a b E F : Nat)
    (h : q * a + W * E ≤ q * b + W * E)
    (k : q * b + W * F ≤ q * a + W * F)
    (hq : 0 < q) : a = b := by
  have le (m n t : Nat) (hh : m + t ≤ n + t) : m ≤ n :=
    Nat.le_of_not_lt fun rev => Nat.not_le_of_gt (Nat.add_lt_add_right rev t) hh
  exact Nat.le_antisymm (Nat.le_of_mul_le_mul_left (le _ _ _ h) hq)
    (Nat.le_of_mul_le_mul_left (le _ _ _ k) hq)
