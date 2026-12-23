<?php
// Core URL router mapping registered paths to Controller@method handlers.
class DX_LMS_M_Router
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
        if (!is_string($controller) || !preg_match('/^[A-Za-z][A-Za-z0-9_]*$/D', $controller)) {
            return null;
        }

        $directPath = APP_ROOT . '/Controllers/' . $controller . '.php';
        if (file_exists($directPath)) {
            return $directPath;
        }

        foreach ($this->moduleFolders as $folder) {
            $subPath = APP_ROOT . '/Controllers/' . $folder . '/' . $controller . '.php';
            if (file_exists($subPath)) {
                return $subPath;
            }
        }

        return null;
    }

    // Matches the normalized request URI against registered routes and invokes the handler.
    public function dispatch($uri)
    {
        $uri = strtok($uri, '?');

        $scriptName = dirname($_SERVER['SCRIPT_NAME']);
        if ($scriptName !== '/' && $scriptName !== '\\') {
            $uri = str_replace($scriptName, '', $uri);
        }

        if (empty($uri)) {
            $uri = '/';
        }

        if (array_key_exists($uri, $this->routes)) {
            $action = $this->routes[$uri];
            [$controller, $method] = explode('@', $action);

            $controllerFile = $this->findControllerFile($controller);
            if ($controllerFile) {
                require_once $controllerFile;
                if (class_exists($controller)) {
                    $controllerObj = new $controller();
                    if (method_exists($controllerObj, $method)) {
                        $controllerObj->$method();
                        return;
                    }
                }
            }
            renderStudentErrorPage(500);
        } else {
            renderStudentErrorPage(404);
        }
    }
}
