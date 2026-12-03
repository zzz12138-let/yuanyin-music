import request from './request';

export const getDailyQuiz = () => request.get('/quiz/daily');
export const getPracticeQuiz = (count = 5) => request.get('/quiz/practice', { params: { count } });
export const submitQuizAnswer = (payload) => request.post('/quiz/answer', payload);
export const getQuizMe = () => request.get('/quiz/me');
export const updateQuizSetting = (allowQuiz) => request.put('/quiz/setting', { allowQuiz });

export const getQuizModes = () => request.get('/quiz/modes');
export const startGuessQuiz = (type, count = 5) => request.get('/quiz/guess', { params: { type, count } });
export const submitTypedAnswer = (payload) => request.post('/quiz/typed/answer', payload);
