import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { feedbackApi } from '@/api/endpoints';
import { describeError, toApiError } from '@/api/errors';
import { useAuth } from '@/auth/context';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { AccessDeniedState, EmptyState, ErrorState } from '@/components/ui/States';
import { SkeletonForm } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { useToast } from '@/components/ui/Toast';
import { colors, fonts, radii, spacing } from '@/theme';
import type { FeedbackQuestion } from '@/types/api';

interface AnswerState {
  rating?: number;
  value?: string;
  valueJson?: string[];
}

export default function FeedbackScreen() {
  const router = useRouter();
  const { can } = useAuth();
  if (!can('feedback:submit_self')) {
    return (
      <Screen>
        <Card>
          <AccessDeniedState
            title="Feedback is not available to you"
            message="Submitting event feedback is available to registered participants."
            onBack={() => router.back()}
          />
        </Card>
      </Screen>
    );
  }
  return <FeedbackContent />;
}

function FeedbackContent() {
  const { registrationId, eventId, title } = useLocalSearchParams<{
    registrationId: string;
    eventId?: string;
    title?: string;
  }>();
  const router = useRouter();
  const toast = useToast();

  const formQuery = useQuery({
    queryKey: ['feedback-form', eventId],
    queryFn: () => feedbackApi.getForm(String(eventId)),
    enabled: Boolean(eventId),
    retry: false,
  });

  const [answers, setAnswers] = useState<Record<string, AnswerState>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);

  const setAnswer = (questionId: string, patch: Partial<AnswerState>) => {
    setAnswers((current) => ({
      ...current,
      [questionId]: { ...(current[questionId] ?? {}), ...patch },
    }));
    setErrors((current) => {
      if (!current[questionId]) return current;
      const next = { ...current };
      delete next[questionId];
      return next;
    });
  };

  const validate = (questions: FeedbackQuestion[]): boolean => {
    const nextErrors: Record<string, string> = {};
    for (const question of questions) {
      if (!question.isRequired) continue;
      const answer = answers[question.id];
      const answered =
        question.questionType === 'RATING'
          ? answer?.rating !== undefined
          : question.questionType === 'MULTI_CHOICE'
            ? Array.isArray(answer?.valueJson) && answer.valueJson.length > 0
            : Boolean(answer?.value && answer.value.trim().length > 0);
      if (!answered) nextErrors[question.id] = 'This question is required.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const submit = async (questions: FeedbackQuestion[]) => {
    if (submitting || !eventId) return;
    if (!validate(questions)) {
      setFormError('Please answer the required questions before submitting.');
      return;
    }
    setFormError(null);
    setSubmitting(true);
    try {
      const payload = questions
        .map((question) => {
          const answer = answers[question.id];
          if (!answer) return null;
          if (question.questionType === 'RATING') {
            return answer.rating !== undefined
              ? { questionId: question.id, rating: answer.rating }
              : null;
          }
          if (question.questionType === 'MULTI_CHOICE') {
            return Array.isArray(answer.valueJson) && answer.valueJson.length > 0
              ? { questionId: question.id, valueJson: answer.valueJson }
              : null;
          }
          if (answer.value && answer.value.trim().length > 0) {
            return { questionId: question.id, value: answer.value.trim() };
          }
          return null;
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      await feedbackApi.submit(String(eventId), payload);
      setSubmitted(true);
      toast.ok('Thank you for your feedback!');
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.code === 'feedback_already_submitted') {
        setAlreadySubmitted(true);
      } else if (apiError.code === 'feedback_closed' || apiError.code === 'not_eligible') {
        setFormError(apiError.message);
      } else {
        setFormError(describeError(error, 'Could not submit feedback.'));
      }
      toast.error(describeError(error, 'Could not submit feedback.'));
    } finally {
      setSubmitting(false);
    }
  };

  const header = (
    <View style={styles.topRow}>
      <Pressable onPress={() => router.back()} style={styles.backButton} accessibilityLabel="Go back">
        <Ionicons name="chevron-back" size={21} color={colors.ink} />
      </Pressable>
      <View style={styles.topText}>
        <Text style={styles.topTitle}>Feedback</Text>
        <Text style={styles.topSub} numberOfLines={1}>
          {title ? decodeURIComponent(String(title)) : 'Event feedback'}
        </Text>
      </View>
    </View>
  );

  if (submitted || alreadySubmitted) {
    return (
      <Screen>
        {header}
        <View style={styles.successWrap}>
          <View style={styles.successRing}>
            <Ionicons name="heart" size={28} color={colors.okInk} />
          </View>
          <Text style={styles.successTitle}>
            {submitted ? 'Thank you for your feedback' : 'Feedback already submitted'}
          </Text>
          <Text style={styles.successCopy}>
            {submitted
              ? 'Your response has been sent to the event organizers.'
              : 'You have already shared feedback for this event. Only one submission is allowed per registration.'}
          </Text>
          <Button
            label="Back to my registration"
            variant="secondary"
            onPress={() => router.back()}
          />
          <Button label="Back to home" variant="ghost" onPress={() => router.replace('/')} />
        </View>
      </Screen>
    );
  }

  if (formQuery.isLoading) {
    return (
      <Screen>
        {header}
        <SkeletonForm withHeader={false} />
      </Screen>
    );
  }

  if (formQuery.isError || !formQuery.data) {
    return (
      <Screen>
        {header}
        <ErrorState
          title="Feedback unavailable"
          message="Could not load the feedback form for this event."
          onRetry={() => void formQuery.refetch()}
        />
      </Screen>
    );
  }

  const form = formQuery.data;
  const questions = form.questions ?? [];

  if (!form.isEnabled || questions.length === 0) {
    return (
      <Screen>
        {header}
        <Card>
          <EmptyState
            icon="chatbubble-ellipses-outline"
            title="Feedback is not open"
            message="The organizer has not opened a feedback form for this event."
          />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      {header}

      <View style={styles.intro}>
        <Text style={styles.introTitle}>{title ? decodeURIComponent(String(title)) : 'Share your feedback'}</Text>
        <Text style={styles.introSub}>
          Your answers go directly to the event organizers. One submission per registration.
        </Text>
      </View>

      {questions.map((question, index) => {
        const answer = answers[question.id] ?? {};
        return (
          <Card key={question.id} style={styles.questionCard}>
            <Text style={styles.questionLabel}>
              {index + 1}. {question.label}
              {question.isRequired ? <Text style={styles.required}> *</Text> : null}
            </Text>

            {question.questionType === 'RATING' ? (
              <View style={styles.ratingRow}>
                {[1, 2, 3, 4, 5].map((value) => {
                  const selected = answer.rating === value;
                  return (
                    <Pressable
                      key={value}
                      onPress={() => setAnswer(question.id, { rating: value })}
                      style={[styles.ratingButton, selected && styles.ratingButtonSelected]}
                      accessibilityLabel={`${value} out of 5`}
                      accessibilityRole="button"
                    >
                      <Ionicons
                        name={selected ? 'star' : 'star-outline'}
                        size={20}
                        color={selected ? '#FFFDF7' : colors.brandStrong}
                      />
                      <Text style={[styles.ratingValue, selected && styles.ratingValueSelected]}>
                        {value}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {question.questionType === 'TEXT' ? (
              <TextField
                placeholder="Write your answer"
                multiline
                value={answer.value ?? ''}
                onChangeText={(text) => setAnswer(question.id, { value: text })}
                error={errors[question.id]}
              />
            ) : null}

            {question.questionType === 'SINGLE_CHOICE' || question.questionType === 'MULTI_CHOICE' ? (
              <View style={styles.optionsWrap}>
                {(question.options ?? []).map((option) => {
                  const multiple = question.questionType === 'MULTI_CHOICE';
                  const selected = multiple
                    ? (answer.valueJson ?? []).includes(option)
                    : answer.value === option;
                  const onPress = () => {
                    if (multiple) {
                      const current = answer.valueJson ?? [];
                      const next = current.includes(option)
                        ? current.filter((item) => item !== option)
                        : [...current, option];
                      setAnswer(question.id, { valueJson: next });
                    } else {
                      setAnswer(question.id, { value: option });
                    }
                  };
                  return (
                    <Pressable
                      key={option}
                      onPress={onPress}
                      style={[styles.option, selected && styles.optionSelected]}
                    >
                      <Text style={[styles.optionText, selected && styles.optionTextSelected]}>
                        {option}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {errors[question.id] ? (
              <Text style={styles.error}>{errors[question.id]}</Text>
            ) : null}
          </Card>
        );
      })}

      {formError ? (
        <View style={styles.errorBanner}>
          <Ionicons name="alert-circle" size={16} color={colors.badInk} />
          <Text style={styles.errorBannerText}>{formError}</Text>
        </View>
      ) : null}

      <Button
        label="Submit feedback"
        icon="send-outline"
        fullWidth
        loading={submitting}
        disabled={submitting}
        onPress={() => void submit(questions)}
      />

      <Text style={styles.registrationRef}>
        Registration ref: {String(registrationId ?? '').slice(0, 8).toUpperCase()}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.ink,
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  topText: { flex: 1, minWidth: 0 },
  topTitle: { fontFamily: fonts.bold, fontSize: 20, fontWeight: '800', color: colors.ink },
  topSub: { fontSize: 11.5, color: colors.ink3, marginTop: 1 },
  intro: { gap: 4 },
  introTitle: {
    fontFamily: fonts.bold,
    fontSize: 20,
    lineHeight: 25,
    fontWeight: '800',
    letterSpacing: -0.3,
    color: colors.ink,
  },
  introSub: { fontSize: 12, lineHeight: 18, color: colors.ink3 },
  questionCard: { gap: spacing.md },
  questionLabel: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '700',
    color: colors.ink,
  },
  required: { color: colors.accentStrong },
  ratingRow: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  ratingButton: {
    width: 48,
    height: 54,
    borderRadius: radii.md,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  ratingButtonSelected: { backgroundColor: colors.brandInk },
  ratingValue: { fontSize: 11, fontWeight: '700', color: colors.ink2 },
  ratingValueSelected: { color: '#FFFFFF' },
  optionsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  option: {
    minHeight: 36,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionSelected: { backgroundColor: colors.brandInk, borderColor: colors.brandInk },
  optionText: { fontSize: 12, fontWeight: '600', color: colors.ink2 },
  optionTextSelected: { color: '#FFFFFF' },
  error: { fontSize: 11.5, color: colors.badInk },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.badWash,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  errorBannerText: { flex: 1, fontSize: 12, lineHeight: 17, color: colors.badInk, fontWeight: '600' },
  successWrap: { alignItems: 'center', gap: spacing.md, paddingTop: spacing.xxl },
  successRing: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: colors.okWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successTitle: {
    fontFamily: fonts.bold,
    fontSize: 22,
    fontWeight: '800',
    color: colors.ink,
    textAlign: 'center',
  },
  successCopy: {
    fontSize: 13,
    lineHeight: 20,
    color: colors.ink3,
    textAlign: 'center',
    maxWidth: 320,
    marginBottom: spacing.sm,
  },
  registrationRef: { textAlign: 'center', fontSize: 10.5, color: colors.ink4 },
});
