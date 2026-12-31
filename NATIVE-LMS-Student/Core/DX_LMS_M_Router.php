<?php

// Core URL router mapping registered paths to Controller@method handlers.
class DxLmsMRouter
{
    private $routes = [];
    private $moduleFolders = [
        'Auth', 'Student', 'Student/Dashboard', 'Student/Courses', 'Student/Learning',
        'Student/Forum', 'Student/History', 'Student/Notifications', 'Student/Profile',
        'Student/Grades', 'Teacher', 'Admin',
    ];
    // Registers a route path and its target Controller@method string.
    public function add($path, $action)
    {
        $this->routes[$path] = $action;
    }

    // Resolves a safe controller class name to its PHP file path.
    private function findControllerFile($controller)
    {
        if (!is_string($controller) || !preg_match('/^[A-Za-z]\w*$/D', $controller)) {
            return null;
        }

        $directPath = APP_ROOT . '/Controllers/' . $controller . '.php';
        $resolved = file_exists($directPath) ? $directPath : null;

        if ($resolved === null) {
            foreach ($this->moduleFolders as $folder) {
                $subPath = APP_ROOT . '/Controllers/' . $folder . '/' . $controller . '.php';
                if (file_exists($subPath)) {
                    $resolved = $subPath;
                    break;
                }
            }
        }

        return $resolved;
    }

    // Maps a SAP controller filename (DX_LMS_*) to its PascalCase PHP class name.
    public static function resolveControllerClass(string $controller): string
    {
        if (str_starts_with($controller, 'DX_LMS_')) {
            return 'DxLms' . str_replace('_', '', substr($controller, 6));
        }

        return str_contains($controller, '_') ? str_replace('_', '', $controller) : $controller;
    }

    // Normalizes the request URI by stripping query strings and base script paths.
    private function normalizeUri(string $uri): string
    {
        $cleanUri = strtok($uri, '?');
        $cleanUri = is_string($cleanUri) ? $cleanUri : '';
        $rawScript = (string) ($_SERVER['SCRIPT_NAME'] ?? '');
        $scriptName = str_ends_with($rawScript, '.php') ? dirname($rawScript) : '';
        if ($scriptName !== '' && $scriptName !== '/' && $scriptName !== '\\' && $scriptName !== '.') {
            $cleanUri = str_replace($scriptName, '', $cleanUri);
        }
        return empty($cleanUri) ? '/' : $cleanUri;
    }

    // Resolves the loaded controller class name (PascalCase first, legacy SAP fallback second).
    private function resolveExistingControllerClass(string $controller): ?string
    {
        $controllerClass = self::resolveControllerClass($controller);
        if (class_exists($controllerClass)) {
            return $controllerClass;
        }
        return class_exists($controller) ? $controller : null;
    }

    // Matches the normalized request URI against registered routes and invokes the handler.
    public function dispatch($uri)
    {
        $normalizedUri = $this->normalizeUri((string) $uri);
        if (!array_key_exists($normalizedUri, $this->routes)) {
            renderStudentErrorPage(404);
            return;
        }

        [$controller, $method] = explode('@', $this->routes[$normalizedUri]);
        $controllerFile = $this->findControllerFile($controller);
        if ($controllerFile) {
            require_once $controllerFile;
            $resolvedClass = $this->resolveExistingControllerClass((string) $controller);
            if ($resolvedClass !== null && method_exists($resolvedClass, $method)) {
                (new $resolvedClass())->$method();
                return;
            }
        }
        renderStudentErrorPage(500);
    }
}
