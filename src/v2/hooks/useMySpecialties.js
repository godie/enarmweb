import { useState, useEffect, useMemo, useCallback } from 'react';
import Auth from '../../modules/Auth';
import ExamService from '../../services/ExamService';
import { normalizePreferences } from '../utils/preferences';

export const SPECIALTIES_FALLBACK_HINT = 'Configura tus especialidades en tu perfil para enfocar tu práctica.';

export function getOrderedPreferredIds(preferences) {
    const prefs = normalizePreferences(preferences);
    const hasExplicitList = Array.isArray(prefs.specialties);
    const explicitIds = hasExplicitList ? prefs.specialties.map((id) => String(id)) : [];
    const unique = [...new Set(explicitIds)];
    const priorityRaw = prefs.priority_category_id != null ? String(prefs.priority_category_id) : null;

    // Explicit [] means the player cleared the list; don't resurrect a legacy priority.
    if (unique.length === 0) {
        if (!hasExplicitList && priorityRaw) {
            return { ids: [priorityRaw], priorityId: priorityRaw };
        }
        return { ids: [], priorityId: null };
    }
    const priorityId = priorityRaw && unique.includes(priorityRaw) ? priorityRaw : null;
    const ids = priorityId
        ? [priorityId, ...unique.filter((id) => id !== priorityId)]
        : unique;
    return { ids, priorityId };
}

export function applyMySpecialties(allSpecialties, preferences) {
    const categories = Array.isArray(allSpecialties) ? allSpecialties : [];
    const { ids } = getOrderedPreferredIds(preferences);
    const byId = new Map(categories.map((category) => [String(category.id), category]));
    const mine = ids.map((id) => byId.get(id)).filter(Boolean);
    if (mine.length === 0) {
        return {
            mySpecialties: [],
            hasPreferences: false,
            usingFallback: true,
            visibleSpecialties: categories,
        };
    }
    return {
        mySpecialties: mine,
        hasPreferences: true,
        usingFallback: false,
        visibleSpecialties: mine,
    };
}

export function filterSpecialtyOptions(categories, query) {
    const list = Array.isArray(categories) ? categories : [];
    const term = String(query || '').trim().toLowerCase();
    if (!term) return list;
    return list.filter((category) => String(category?.name || '').toLowerCase().includes(term));
}

export default function useMySpecialties(options = {}) {
    const loadCategories = options.loadCategories !== false;
    const [categories, setCategories] = useState(Array.isArray(options.categories) ? options.categories : []);
    const [loading, setLoading] = useState(loadCategories);
    const [error, setError] = useState(null);
    const [showAll, setShowAll] = useState(false);

    const fetchCategories = useCallback(async ({ forceRefresh = false } = {}) => {
        if (!loadCategories) return;
        setLoading(true);
        setError(null);
        try {
            if (typeof ExamService.loadCategories !== 'function') {
                setCategories([]);
                return;
            }
            const res = forceRefresh
                ? await ExamService.loadCategories({ forceRefresh: true })
                : await ExamService.loadCategories();
            setCategories(Array.isArray(res.data) ? res.data : []);
        } catch (err) {
            console.error('Error loading categories:', err?.response?.status ?? err?.message ?? 'sin estado');
            setCategories([]);
            setError('No se pudieron cargar las especialidades.');
        } finally {
            setLoading(false);
        }
    }, [loadCategories]);

    const retry = useCallback(() => fetchCategories({ forceRefresh: true }), [fetchCategories]);

    useEffect(() => {
        if (loadCategories) fetchCategories();
    }, [loadCategories, fetchCategories]);

    const preferences = useMemo(() => {
        try {
            return normalizePreferences(Auth.getUserInfo()?.preferences);
        } catch {
            return {};
        }
    }, []);

    const ordered = useMemo(() => getOrderedPreferredIds(preferences), [preferences]);
    const derived = useMemo(() => applyMySpecialties(categories, preferences), [categories, preferences]);
    const visibleSpecialties = derived.usingFallback || showAll
        ? categories
        : derived.mySpecialties;
    const preferredIds = derived.hasPreferences
        ? ordered.ids.filter((id) => derived.mySpecialties.some((category) => String(category.id) === id))
        : [];
    const toggleShowAll = useCallback(() => setShowAll((prev) => !prev), []);

    return {
        allSpecialties: categories,
        mySpecialties: derived.mySpecialties,
        visibleSpecialties,
        preferredIds,
        hasPreferences: derived.hasPreferences,
        usingFallback: derived.usingFallback,
        showAll: derived.usingFallback ? true : showAll,
        setShowAll,
        showAllToggleVisible: derived.hasPreferences,
        toggleShowAll,
        loading,
        error,
        retry,
    };
}
