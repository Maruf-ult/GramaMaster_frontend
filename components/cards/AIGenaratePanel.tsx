"use client";

import { apiClient } from "@/lib/api/api-client";
import { apiEndpoints } from "@/lib/api/endpoints";
import {
  AIQuestionDto,
  DifficultyType,
  GenerateQuestionsRequest,
  ProblemType,
} from "@/types/ai";
import { ApiResponse } from "@/types/common";
import type { CurriculumRequest } from "@/types/curriculum";
import type { TopicRequest } from "@/types/topics";
import { cn } from "@/lib/utils";
import { Loader2, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Label } from "../ui/label";
import { Input } from "../ui/input";
import { Button } from "../ui/button";

const PROBLEM_TYPES: ProblemType[] = [
  "MCQ",
  "FillBlank",
  "Narration",
  "Modifier",
  "Connectors",
  "SentenceCompletion",
  "RightFormVerb",
  "SynonymAntonym",
  "Punctuation",
];
const DIFFICULTIES: DifficultyType[] = ["Easy", "Medium", "Hard"];

export function AIGeneratePanel({
  onAddProblems,
  defaultCurriculumId,
}: {
  onAddProblems: (ids: string[]) => void;
  defaultCurriculumId?: string;
}) {
  const [curricula, setCurricula] = useState<CurriculumRequest[]>([]);
  const [topics, setTopics] = useState<TopicRequest[]>([]);
  const [loadingMeta, setLoadingMeta] = useState(true);

  const [curriculumId, setCurriculumId] = useState(defaultCurriculumId ?? "");
  const [topicId, setTopicId] = useState("");
  const [problemType, setProblemType] = useState<ProblemType>("MCQ");
  const [difficulty, setDifficulty] = useState<DifficultyType>("Medium");
  const [count, setCount] = useState(5);
  const [saveToDb, setSaveToDb] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState<AIQuestionDto[]>([]);

  useEffect(() => {
    const loadMeta = async () => {
      try {
        const [currRes, topicsRes] = await Promise.all([
          apiClient<ApiResponse<CurriculumRequest[]>>(
            apiEndpoints.curriculumns.getAll
          ),
          apiClient<ApiResponse<TopicRequest[]>>(apiEndpoints.topics.getAll),
        ]);

        const currList = currRes.success && currRes.data ? currRes.data : [];
        const topicList =
          topicsRes.success && topicsRes.data ? topicsRes.data : [];

        setCurricula(currList);
        setTopics(topicList);

        const initialCurr =
          defaultCurriculumId || (currList.length > 0 ? currList[0].id : "");
        setCurriculumId(initialCurr);

        const matchingTopics = topicList.filter(
          (t) => !initialCurr || t.curriculumId === initialCurr
        );
        if (matchingTopics.length > 0) {
          setTopicId(matchingTopics[0].id);
        } else if (topicList.length > 0) {
          setTopicId(topicList[0].id);
        }
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Failed to load curricula and topics.";
        toast.error(message);
      } finally {
        setLoadingMeta(false);
      }
    };

    loadMeta();
  }, []);

  useEffect(() => {
    if (defaultCurriculumId) {
      setCurriculumId(defaultCurriculumId);
    }
  }, [defaultCurriculumId]);

  const filteredTopics = useMemo(() => {
    if (!curriculumId) return topics;
    const matched = topics.filter((t) => t.curriculumId === curriculumId);
    return matched.length > 0 ? matched : topics;
  }, [topics, curriculumId]);

  useEffect(() => {
    if (
      filteredTopics.length > 0 &&
      !filteredTopics.some((t) => t.id === topicId)
    ) {
      setTopicId(filteredTopics[0].id);
    }
  }, [filteredTopics, topicId]);

  const handleGenerate = async () => {
    if (!curriculumId) {
      toast.warning("Please select a curriculum first.");
      return;
    }
    if (!topicId) {
      toast.warning("Please select a grammar topic first.");
      return;
    }

    setGenerating(true);
    try {
      const payload: GenerateQuestionsRequest = {
        topicId,
        curriculumId,
        problemType,
        difficulty,
        count: Math.min(20, Math.max(1, Number(count) || 5)),
        saveToDatabase: saveToDb,
      };
      const res = await apiClient<ApiResponse<AIQuestionDto[]>>(
        apiEndpoints.ai.generateQuestions,
        { method: "POST", body: JSON.stringify(payload) }
      );
      if (res.success && Array.isArray(res.data)) {
        setGenerated(res.data);

        const createdIds = res.data
          .map((q) => q.problemId)
          .filter((id): id is string => Boolean(id));

        if (saveToDb && createdIds.length > 0) {
          onAddProblems(createdIds);
          toast.success(
            `${createdIds.length} AI questions generated, saved, and added!`
          );
        } else {
          toast.success(`${res.data.length} questions generated.`);
        }
      } else {
        toast.error(res.message || "AI generation failed.");
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Something went wrong.";
      toast.error(message);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-4 space-y-4">
      <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
        <Sparkles className="w-4 h-4" />
        <span className="text-sm font-semibold">AI Question Generator</span>
      </div>

      {loadingMeta ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading curricula and topics...
        </div>
      ) : curricula.length === 0 || topics.length === 0 ? (
        <p className="text-xs text-amber-600 bg-amber-500/10 border border-amber-500/20 rounded-lg p-3">
          {curricula.length === 0
            ? "No curricula found in the database yet. Register a student or ask an admin to add a curriculum."
            : "No grammar topics found yet. Ask an admin to create topics in /admin/topics."}
        </p>
      ) : (
        <>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Curriculum</Label>
              <select
                value={curriculumId}
                onChange={(e) => setCurriculumId(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                {curricula.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Grammar Topic</Label>
              <select
                value={topicId}
                onChange={(e) => setTopicId(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                {filteredTopics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Problem Type</Label>
              <select
                value={problemType}
                onChange={(e) => setProblemType(e.target.value as ProblemType)}
                className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                {PROBLEM_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Difficulty</Label>
              <select
                value={difficulty}
                onChange={(e) =>
                  setDifficulty(e.target.value as DifficultyType)
                }
                className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                {DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Question Count</Label>
              <Input
                type="number"
                min={1}
                max={20}
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm cursor-pointer w-fit">
            <input
              type="checkbox"
              checked={saveToDb}
              onChange={(e) => setSaveToDb(e.target.checked)}
              className="rounded"
            />
            <span>Save generated questions to database</span>
          </label>

          <Button
            type="button"
            onClick={handleGenerate}
            disabled={generating}
            className="bg-blue-600 hover:bg-blue-700 text-white"
          >
            {generating ? (
              <span className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Generating...
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <Sparkles className="w-4 h-4" />
                Generate Questions
              </span>
            )}
          </Button>
        </>
      )}

      {generated.length > 0 && (
        <div className="space-y-2 mt-2">
          <p className="text-xs font-semibold text-muted-foreground">
            Preview ({generated.length} questions):
          </p>
          {generated.map((q, i) => (
            <div
              key={q.problemId ?? i}
              className="text-xs p-3 rounded-lg bg-background border border-border space-y-1"
            >
              <p className="font-medium">
                {i + 1}. {q.questionText}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {q.options.map((opt, j) => (
                  <span
                    key={j}
                    className={cn(
                      "px-2 py-0.5 rounded-full border text-[10px]",
                      opt === q.correctAnswer
                        ? "border-green-500/50 bg-green-500/10 text-green-600"
                        : "border-border text-muted-foreground"
                    )}
                  >
                    {opt}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
