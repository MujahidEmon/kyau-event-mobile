import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { eventsApi, feedbackApi } from '@/api/endpoints';
import { describeError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChipSelect } from '@/components/ui/ChipSelect';
import { Screen } from '@/components/ui/Screen';
import { AccessDeniedState, EmptyState, ErrorState } from '@/components/ui/States';
import { SkeletonList } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { useToast } from '@/components/ui/Toast';
import { colors, fonts, radii, spacing } from '@/theme';
import { titleCase } from '@/lib/format';

const QUESTION_TYPES = ['RATING', 'TEXT', 'SINGLE_CHOICE', 'MULTI_CHOICE'].map((type) => ({
  value: type,
  label: titleCase(type),
}));
const CHOICE_TYPES = ['SINGLE_CHOICE', 'MULTI_CHOICE'];

interface DraftQuestion {
  label: string;
  questionType: string;
  isRequired: boolean;
  optionsText: string;
}

export default function EventFeedbackManagementScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const eventId = Array.isArray(id) ? id[0] : id;
  const queryClient = useQueryClient();
  const { canForEvent } = useAuth();

  const eventQuery = useQuery({
    queryKey: ['event', eventId],
    queryFn: () => eventsApi.detail(String(eventId)),
    enabled: Boolean(eventId),
  });
  const departmentId = eventQuery.data?.departmentId ?? null;
  const canEdit = canForEvent('event:update', eventId, departmentId);
  const canReadSummary = canForEvent('feedback:read_summary', eventId, departmentId);

  const formQuery = useQuery({
    queryKey: ['feedback-form', eventId],
    queryFn: () => feedbackApi.getForm(String(eventId)),
    enabled: Boolean(eventId),
    retry: false,
  });
  const summaryQuery = useQuery({
    queryKey: ['feedback-summary', eventId],
    queryFn: () => feedbackApi.summary(String(eventId)),
    enabled: Boolean(eventId) && canReadSummary,
    retry: false,
  });

  if (eventQuery.isLoading) {
    return (
      <Screen>
        <SkeletonList rows={4} />
      </Screen>
    );
  }

  if (!canEdit && !canReadSummary) {
    return (
      <Screen>
        <Card>
          <AccessDeniedState
            title="Feedback tools are not available to you"
            message="Building feedback forms or viewing summaries requires feedback access on this event."
          />
        </Card>
      </Screen>
    );
  }

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['feedback-form', eventId] });
    void queryClient.invalidateQueries({ queryKey: ['feedback-summary', eventId] });
    void queryClient.invalidateQueries({ queryKey: ['event', eventId] });
  };

  return (
    <Screen
      refreshing={formQuery.isRefetching || summaryQuery.isRefetching}
      onRefresh={() => {
        void formQuery.refetch();
        void summaryQuery.refetch();
        void eventQuery.refetch();
      }}
    >
      <View style={styles.topRow}>
        <View style={{ width: 40, height: 40 }} />
        <View style={styles.topText}>
          <Text style={styles.topTitle}>Feedback</Text>
        </View>
      </View>

      {formQuery.isLoading ? (
        <SkeletonList rows={4} />
      ) : formQuery.isError ? (
        <Card>
          <ErrorState
            message="Could not load the feedback form."
            onRetry={() => void formQuery.refetch()}
          />
        </Card>
      ) : (
        <FeedbackBuilder
          key={`${formQuery.data?.isEnabled}-${formQuery.data?.questions?.length ?? 0}`}
          eventId={String(eventId)}
          initial={formQuery.data}
          canEdit={canEdit}
          onSaved={() => {
            invalidate();
          }}
        />
      )}

      {canReadSummary ? (
        <Card style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardTitleRow}>
              <Ionicons name="stats-chart-outline" size={18} color={colors.brandStrong} />
              <Text style={styles.cardTitle}>Summary</Text>
            </View>
            <Badge label="Anonymous" tone="quiet" dot={false} />
          </View>
          {summaryQuery.isLoading ? (
            <SkeletonList rows={3} />
          ) : summaryQuery.isError ? (
            <ErrorState
              message="Could not load the feedback summary."
              onRetry={() => void summaryQuery.refetch()}
            />
          ) : !summaryQuery.data || Number(summaryQuery.data.submissions ?? 0) === 0 ? (
            <EmptyState
              icon="chatbubble-ellipses-outline"
              title="No feedback yet"
              message="Enable the form and collect submissions to see aggregate results."
            />
          ) : (
            <>
              <View style={styles.summaryTop}>
                <Text style={styles.summaryCount}>{summaryQuery.data.submissions}</Text>
                <Text style={styles.summaryLabel}>
                  submission{Number(summaryQuery.data.submissions) === 1 ? '' : 's'}
                </Text>
              </View>
              {(summaryQuery.data.questions ?? []).map((question: any) => (
                <View key={question.id ?? question.label} style={styles.summaryQuestion}>
                  <Text style={styles.summaryQuestionTitle}>{question.label}</Text>
                  <Text style={styles.summaryMeta}>
                    {titleCase(question.questionType)} · {question.responses ?? 0} responses
                  </Text>
                  {(question.comments ?? []).map((comment: string, index: number) => (
                    <Text key={index} style={styles.comment}>
                      “{comment}”
                    </Text>
                  ))}
                  {question.average !== null && question.average !== undefined ? (
                    <View style={styles.averageRow}>
                      <Text style={styles.averageLabel}>Average rating</Text>
                      <Text style={styles.averageValue}>{question.average} / 5</Text>
                    </View>
                  ) : null}
                  {question.distribution ? (
                    <View style={styles.tagRow}>
                      {Object.entries(question.distribution as Record<string, number>).map(
                        ([rating, count]) => (
                          <View key={rating} style={styles.tag}>
                            <Text style={styles.tagText}>
                              {rating}★ · {count}
                            </Text>
                          </View>
                        ),
                      )}
                    </View>
                  ) : null}
                  {question.counts ? (
                    <View style={styles.tagRow}>
                      {Object.entries(question.counts as Record<string, number>).map(
                        ([option, count]) => (
                          <View key={option} style={styles.tag}>
                            <Text style={styles.tagText}>
                              {option} · {count}
                            </Text>
                          </View>
                        ),
                      )}
                    </View>
                  ) : null}
                </View>
              ))}
            </>
          )}
        </Card>
      ) : null}
    </Screen>
  );
}

function FeedbackBuilder({
  eventId,
  initial,
  canEdit,
  onSaved,
}: {
  eventId: string;
  initial: any;
  canEdit: boolean;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [isEnabled, setIsEnabled] = useState(Boolean(initial?.isEnabled));
  const [questions, setQuestions] = useState<DraftQuestion[]>(
    (initial?.questions ?? []).map((question: any) => ({
      label: question.label ?? '',
      questionType: question.questionType ?? 'RATING',
      isRequired: Boolean(question.isRequired),
      optionsText: Array.isArray(question.options) ? question.options.join(', ') : '',
    })),
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const updateQuestion = (index: number, patch: Partial<DraftQuestion>) => {
    setQuestions((current) =>
      current.map((question, questionIndex) =>
        questionIndex === index ? { ...question, ...patch } : question,
      ),
    );
  };

  const removeQuestion = (index: number) => {
    setQuestions((current) => current.filter((_, questionIndex) => questionIndex !== index));
  };

  const save = async () => {
    if (saving) return;
    if (questions.length === 0) {
      setError('Add at least one feedback question before saving.');
      return;
    }
    for (const [index, question] of questions.entries()) {
      if (question.label.trim().length < 2) {
        setError(`Question ${index + 1} needs a label of at least 2 characters.`);
        return;
      }
      if (CHOICE_TYPES.includes(question.questionType)) {
        const options = question.optionsText
          .split(',')
          .map((option) => option.trim())
          .filter(Boolean);
        if (options.length === 0) {
          setError(`Question ${index + 1} needs options separated by commas.`);
          return;
        }
      }
    }
    setError(null);
    setSaving(true);
    try {
      await feedbackApi.saveForm(eventId, {
        isEnabled,
        questions: questions.map((question, index) => {
          const needsOptions = CHOICE_TYPES.includes(question.questionType);
          return {
            label: question.label.trim(),
            questionType: question.questionType,
            isRequired: question.isRequired,
            orderIndex: index,
            ...(needsOptions
              ? {
                  options: question.optionsText
                    .split(',')
                    .map((option) => option.trim())
                    .filter(Boolean),
                }
              : {}),
          };
        }),
      });
      toast.ok('Feedback form saved.');
      onSaved();
    } catch (err: any) {
      const message =
        err?.code === 'feedback_has_submissions' || err?.response?.data?.code === 'feedback_has_submissions'
          ? 'People have already answered, so the questions cannot change. You can still turn the form on or off.'
          : describeError(err, 'Could not save the feedback form.');
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.cardTitleRow}>
          <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.brandStrong} />
          <Text style={styles.cardTitle}>Feedback form</Text>
        </View>
        <Switch
          value={isEnabled}
          onValueChange={setIsEnabled}
          disabled={!canEdit}
          trackColor={{ false: colors.line2, true: colors.brand }}
          thumbColor="#FFFFFF"
        />
      </View>
      <Text style={styles.hintText}>
        {isEnabled
          ? 'Participants can submit feedback once per confirmed registration.'
          : 'Feedback is disabled for this event.'}
        {canEdit ? ' Once someone has answered, you can only turn the form on or off.' : ''}
      </Text>

      {questions.length === 0 ? (
        <Text style={styles.hintText}>No questions yet.</Text>
      ) : (
        questions.map((question, index) => {
          const needsOptions = CHOICE_TYPES.includes(question.questionType);
          return (
            <View key={index} style={styles.questionCard}>
              <View style={styles.questionHeader}>
                <Text style={styles.questionIndex}>Question {index + 1}</Text>
                {canEdit ? (
                  <Pressable onPress={() => removeQuestion(index)} hitSlop={8}>
                    <Text style={styles.removeLink}>Remove</Text>
                  </Pressable>
                ) : null}
              </View>
              <TextField
                label="Label"
                value={question.label}
                editable={canEdit}
                onChangeText={(text) => updateQuestion(index, { label: text })}
                placeholder="e.g. How was the event?"
              />
              <ChipSelect
                label="Type"
                value={question.questionType}
                onChange={(value) => updateQuestion(index, { questionType: value })}
                options={QUESTION_TYPES}
              />
              {needsOptions ? (
                <TextField
                  label="Options"
                  value={question.optionsText}
                  editable={canEdit}
                  onChangeText={(text) => updateQuestion(index, { optionsText: text })}
                  placeholder="Excellent, Good, Average, Poor"
                  hint="Separate options with commas."
                />
              ) : null}
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Required</Text>
                <Switch
                  value={question.isRequired}
                  onValueChange={(value) => updateQuestion(index, { isRequired: value })}
                  disabled={!canEdit}
                  trackColor={{ false: colors.line2, true: colors.brand }}
                  thumbColor="#FFFFFF"
                />
              </View>
            </View>
          );
        })
      )}

      {canEdit ? (
        <>
          <Button
            label="Add question"
            variant="secondary"
            icon="add-outline"
            fullWidth
            onPress={() =>
              setQuestions((current) => [
                ...current,
                { label: '', questionType: 'RATING', isRequired: false, optionsText: '' },
              ])
            }
          />
          {error ? <Text style={styles.errorText}>{error}</Text> : null}
          <Button
            label="Save feedback form"
            icon="checkmark-outline"
            loading={saving}
            disabled={saving}
            fullWidth
            onPress={() => void save()}
          />
        </>
      ) : error ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  topText: { flex: 1, minWidth: 0 },
  topTitle: { fontFamily: fonts.bold, fontSize: 20, fontWeight: '800', color: colors.ink },
  topSub: { fontSize: 11.5, color: colors.ink3, marginTop: 1 },
  card: { gap: spacing.sm },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1, minWidth: 0 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 15, fontWeight: '800', color: colors.ink },
  hintText: { fontSize: 11.5, lineHeight: 17, color: colors.ink3 },
  questionCard: {
    backgroundColor: colors.surface2,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
    gap: spacing.sm,
  },
  questionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  questionIndex: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.brandStrong,
  },
  removeLink: { fontSize: 11.5, fontWeight: '700', color: colors.badInk },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  switchLabel: { fontSize: 12.5, fontWeight: '700', color: colors.ink2 },
  errorText: { fontSize: 12, lineHeight: 17, color: colors.badInk, fontWeight: '600' },
  comment: { fontSize: 12.5, lineHeight: 18, color: colors.ink2 },
  summaryTop: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  summaryCount: { fontFamily: fonts.bold, fontSize: 26, fontWeight: '800', color: colors.ink },
  summaryLabel: { fontSize: 12, color: colors.ink3 },
  summaryQuestion: {
    backgroundColor: colors.surface2,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
    gap: 4,
  },
  summaryQuestionTitle: { fontFamily: fonts.bold, fontSize: 13, fontWeight: '700', color: colors.ink },
  summaryMeta: { fontSize: 11.5, color: colors.ink3 },
  averageRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  averageLabel: { fontSize: 11.5, color: colors.ink3 },
  averageValue: { fontSize: 12.5, fontWeight: '800', color: colors.brandStrong },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  tag: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  tagText: { fontSize: 10.5, fontWeight: '600', color: colors.ink2 },
});
