-- Lean 4.24 core. Exact integer outputs and deterministic functions only.
-- This is a criterion for fitting records, not a proof of causation,
-- future accuracy, or correctness of the JavaScript implementation.
namespace Variables

variable {R K : Type}

def Fits (rows : List R) (key : R → K) (value : R → Int) : Prop :=
  ∃ f : K → Int, ∀ a ∈ rows, f (key a) = value a

def Consistent (rows : List R) (key : R → K) (value : R → Int) : Prop :=
  ∀ a ∈ rows, ∀ b ∈ rows, key a = key b → value a = value b

-- Construct a fit by adding one entry at a time. Unseen keys can return zero.
theorem fits_iff [DecidableEq K] (rows : List R) (key : R → K) (value : R → Int) :
    Fits rows key value ↔ Consistent rows key value := by
  constructor
  · rintro ⟨f, h⟩ a ha b hb same
    exact (h a ha).symm.trans ((congrArg f same).trans (h b hb))
  · induction rows with
    | nil =>
      intro _
      exact ⟨fun _ => 0, fun _ h => nomatch h⟩
    | cons a rows ih =>
      intro h
      obtain ⟨f, hf⟩ := ih (fun b hb c hc => h b (.tail a hb) c (.tail a hc))
      refine ⟨fun k => if key a = k then value a else f k, ?_⟩
      intro b hb
      by_cases same : key a = key b
      · exact (if_pos same).trans (h a (.head _) b hb same)
      · refine (if_neg same).trans (hf b ?_)
        cases hb with
        | head => exact False.elim (same rfl)
        | tail _ ht => exact ht

def extended (key : R → K) (fields : List (R → Int)) (a : R) : K × List Int :=
  (key a, fields.map (fun column => column a))

private theorem differs (fields : List (R → Int)) (a b : R) :
    fields.map (fun c => c a) ≠ fields.map (fun c => c b) ↔
      ∃ c ∈ fields, c a ≠ c b := by
  induction fields with
  | nil =>
    constructor
    · intro h
      exact False.elim (h rfl)
    · rintro ⟨_, h, _⟩
      cases h
  | cons c cs ih =>
    constructor
    · intro h
      by_cases same : c a = c b
      · obtain ⟨d, hd, diff⟩ := ih.mp (by
          intro eq
          apply h
          change c a :: cs.map (fun g => g a) = c b :: cs.map (fun g => g b)
          rw [same, eq])
        exact ⟨d, .tail c hd, diff⟩
      · exact ⟨c, .head _, same⟩
    · rintro ⟨d, hd, diff⟩ eq
      obtain ⟨first, rest⟩ := List.cons.inj eq
      cases hd with
      | head => exact diff first
      | tail _ ht => exact ih.mpr ⟨d, ht, diff⟩ rest

-- Every conflicting pair must be separated by at least one selected column.
theorem extension_iff [DecidableEq K] (rows : List R) (key : R → K)
    (value : R → Int) (fields : List (R → Int)) :
    Fits rows (extended key fields) value ↔
      ∀ a ∈ rows, ∀ b ∈ rows, key a = key b → value a ≠ value b →
        ∃ c ∈ fields, c a ≠ c b := by
  apply (fits_iff _ _ _).trans
  constructor
  · intro h a ha b hb same diff
    exact (differs fields a b).mp (fun eq => diff (h a ha b hb (Prod.ext same eq)))
  · intro h a ha b hb same
    by_cases eq : value a = value b
    · exact eq
    · have witness := h a ha b hb (congrArg Prod.fst same) eq
      exact False.elim ((differs fields a b).mpr witness (congrArg Prod.snd same))

-- Keep the selected key fixed. A new row can collide with either an old
-- or another held-out row. Even a perfect fit on the old rows cannot help.
theorem holdout_refutes (rows holdout : List R) (key : R → K) (value : R → Int)
    {a b : R} (ha : a ∈ rows ++ holdout) (hb : b ∈ holdout)
    (same : key a = key b) (diff : value a ≠ value b) :
    ¬ Fits (rows ++ holdout) key value := by
  rintro ⟨f, h⟩
  exact diff ((h a ha).symm.trans ((congrArg f same).trans (h b (List.mem_append_right rows hb))))

#print axioms fits_iff
#print axioms extension_iff
#print axioms holdout_refutes

end Variables
